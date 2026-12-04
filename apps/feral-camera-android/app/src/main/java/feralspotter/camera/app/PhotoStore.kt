package feralspotter.camera.app

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import feralspotter.camera.core.CapturedPhoto
import java.io.File
import java.io.IOException

/**
 * Saves captures to the shared gallery, under Pictures/FeralCamera. The JPEG
 * and, when present, its DNG are saved as two gallery items with one base name.
 *
 * A save is all or nothing: if the DNG fails, the JPEG just written is removed
 * again, so a retry never leaves duplicate JPEGs behind.
 *
 * Call [save] off the main thread: it copies whole files.
 */
class PhotoStore(private val context: Context) {

  /** The gallery URIs that were written: the JPEG first, then any DNG. */
  data class Saved(val jpeg: Uri, val raw: Uri?)

  /** One written gallery item, and how to take it back out. */
  private class Written(val uri: Uri, val file: File?)

  /**
   * Below API 29 this needs WRITE_EXTERNAL_STORAGE, which the caller requests
   * first. On API 29 and up no permission is needed.
   *
   * @throws IOException when either file cannot be written. Nothing of this
   *   save is left in the gallery.
   */
  fun save(photo: CapturedPhoto, nowMs: Long = System.currentTimeMillis()): Saved {
    val stamp = PhotoFileNames.baseName(nowMs)
    val scoped = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
    // API 29+: MediaStore renames a clash itself. Below that the files are
    // written directly, so the name must be free first.
    val base = if (scoped) stamp else PhotoFileNames.firstFree(stamp, ::legacyNameTaken)

    val jpeg = insert(photo.jpegFile, PhotoFileNames.jpeg(base), MIME_JPEG, scoped)
    val raw = photo.rawFile?.let { rawFile ->
      try {
        insert(rawFile, PhotoFileNames.dng(base), MIME_DNG, scoped)
      } catch (error: Throwable) {
        remove(jpeg)
        throw error as? IOException ?: IOException(error)
      }
    }
    return Saved(jpeg.uri, raw?.uri)
  }

  private fun insert(source: File, displayName: String, mimeType: String, scoped: Boolean): Written =
    if (scoped) insertScoped(source, displayName, mimeType) else insertLegacy(source, displayName, mimeType)

  private fun remove(written: Written) {
    try {
      context.contentResolver.delete(written.uri, null, null)
    } catch (ignored: Throwable) {
      // Best effort: the file delete below still runs.
    }
    written.file?.delete()
  }

  /**
   * API 29+: the item stays pending, and hidden from other apps, until its
   * bytes are written. A failed copy deletes the pending item.
   */
  private fun insertScoped(source: File, displayName: String, mimeType: String): Written {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, RELATIVE_PATH)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val uri = resolver.insert(collection, values)
      ?: throw IOException("MediaStore refused $displayName")
    try {
      val output = resolver.openOutputStream(uri)
        ?: throw IOException("MediaStore gave no stream for $displayName")
      output.use { out -> source.inputStream().use { it.copyTo(out) } }
      values.clear()
      values.put(MediaStore.MediaColumns.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
      return Written(uri, null)
    } catch (error: Throwable) {
      resolver.delete(uri, null, null)
      throw error as? IOException ?: IOException(error)
    }
  }

  /**
   * API 24-28: write the file into Pictures/, then index it. The caller has
   * picked a free name. A failed copy or index deletes the partial file.
   */
  @Suppress("DEPRECATION")
  private fun insertLegacy(source: File, displayName: String, mimeType: String): Written {
    val target = File(legacyAlbum(), displayName)
    var copied = false
    try {
      source.copyTo(target, overwrite = false)
      copied = true
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
        put(MediaStore.MediaColumns.DATA, target.absolutePath)
      }
      val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
        ?: throw IOException("MediaStore refused $displayName")
      return Written(uri, target)
    } catch (error: Throwable) {
      if (copied || error !is FileAlreadyExistsException) target.delete()
      throw error as? IOException ?: IOException(error)
    }
  }

  @Suppress("DEPRECATION")
  private fun legacyAlbum(): File {
    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM)
    if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create $dir")
    return dir
  }

  private fun legacyNameTaken(base: String): Boolean {
    val dir = legacyAlbum()
    return File(dir, PhotoFileNames.jpeg(base)).exists() || File(dir, PhotoFileNames.dng(base)).exists()
  }

  companion object {
    const val ALBUM = "FeralCamera"
    val RELATIVE_PATH = "${Environment.DIRECTORY_PICTURES}/$ALBUM"
    const val MIME_JPEG = "image/jpeg"
    const val MIME_DNG = "image/x-adobe-dng"
  }
}
