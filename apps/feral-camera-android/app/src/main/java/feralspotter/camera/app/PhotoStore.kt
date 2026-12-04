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
 * Call [save] off the main thread: it copies whole files.
 */
class PhotoStore(private val context: Context) {

  /** The gallery URIs that were written: the JPEG first, then any DNG. */
  data class Saved(val jpeg: Uri, val raw: Uri?)

  /**
   * Below API 29 this needs WRITE_EXTERNAL_STORAGE, which the caller requests
   * first. On API 29 and up no permission is needed.
   *
   * @throws IOException when either file cannot be written. A JPEG already
   *   written stays in the gallery; the caller's retry saves a second copy.
   */
  fun save(photo: CapturedPhoto, nowMs: Long = System.currentTimeMillis()): Saved {
    val base = PhotoFileNames.baseName(nowMs)
    val jpeg = insert(photo.jpegFile, PhotoFileNames.jpeg(base), MIME_JPEG)
    val raw = photo.rawFile?.let { insert(it, PhotoFileNames.dng(base), MIME_DNG) }
    return Saved(jpeg, raw)
  }

  private fun insert(source: File, displayName: String, mimeType: String): Uri =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      insertScoped(source, displayName, mimeType)
    } else {
      insertLegacy(source, displayName, mimeType)
    }

  /**
   * API 29+: the item stays pending, and hidden from other apps, until its
   * bytes are written. A failed copy deletes the pending item.
   */
  private fun insertScoped(source: File, displayName: String, mimeType: String): Uri {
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
      return uri
    } catch (error: Throwable) {
      resolver.delete(uri, null, null)
      throw error as? IOException ?: IOException(error)
    }
  }

  /** API 24-28: write the file into Pictures/, then index it. */
  @Suppress("DEPRECATION")
  private fun insertLegacy(source: File, displayName: String, mimeType: String): Uri {
    val dir = File(
      Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
      ALBUM
    )
    if (!dir.isDirectory && !dir.mkdirs()) throw IOException("Cannot create $dir")
    val target = File(dir, displayName)
    source.copyTo(target, overwrite = true)
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.DATA, target.absolutePath)
    }
    return context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
      ?: throw IOException("MediaStore refused $displayName")
  }

  companion object {
    const val ALBUM = "FeralCamera"
    val RELATIVE_PATH = "${Environment.DIRECTORY_PICTURES}/$ALBUM"
    const val MIME_JPEG = "image/jpeg"
    const val MIME_DNG = "image/x-adobe-dng"
  }
}
