package feralspotter.camera.app

import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.view.ViewConfiguration
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.SemanticsNodeInteractionCollection
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.down
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.printToString
import androidx.compose.ui.test.up
import java.io.File

internal data class SavedMediaRow(
  val id: Long,
  val uri: Uri,
  val displayName: String,
  val mimeType: String,
  val sizeBytes: Long
)

internal object DeviceTestSupport {

  /** Standard hardware/fingerprint check for Android emulators vs physical devices. */
  fun isEmulator(): Boolean =
    Build.FINGERPRINT.startsWith("generic") ||
      Build.FINGERPRINT.startsWith("unknown") ||
      Build.FINGERPRINT.contains("sdk_gphone") ||
      Build.MODEL.contains("google_sdk") ||
      Build.MODEL.contains("Emulator") ||
      Build.MODEL.contains("Android SDK built for") ||
      Build.MANUFACTURER.contains("Genymotion") ||
      Build.HARDWARE.contains("goldfish") ||
      Build.HARDWARE.contains("ranchu") ||
      Build.PRODUCT.contains("sdk_gphone") ||
      Build.PRODUCT.contains("emulator")

  fun backCameraSupportsRaw(context: Context): Boolean {
    val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    return manager.cameraIdList.any { id ->
      val chars = manager.getCameraCharacteristics(id)
      val facing = chars.get(CameraCharacteristics.LENS_FACING)
      val caps = chars.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: IntArray(0)
      facing == CameraCharacteristics.LENS_FACING_BACK &&
        CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW in caps
    }
  }

  fun waitUntilShutterReady(
    rule: ComposeTestRule,
    context: Context,
    timeoutMs: Long = 15_000L
  ) {
    val shutterText = context.getString(R.string.shutter)
    rule.waitUntil(timeoutMs) {
      runCatching {
        rule.onNodeWithContentDescription(shutterText).assertIsEnabled()
        true
      }.getOrDefault(false)
    }
  }

  /**
   * Dispatches a real-time long press on the root preview so View-based
   * GestureDetector (which uses SystemClock.uptimeMillis timers) triggers
   * onLongPress instead of seeing synthetic Compose eventTime jumps.
   */
  fun longPressOnPreview(
    rule: ComposeTestRule,
    relativeX: Float = 0.5f,
    relativeY: Float = 0.72f
  ) {
    val holdMs = ViewConfiguration.getLongPressTimeout().toLong() + 250L
    rule.onRoot().performTouchInput {
      down(Offset(width * relativeX, height * relativeY))
    }
    Thread.sleep(holdMs)
    rule.onRoot().performTouchInput {
      up()
    }
  }

  fun waitUntilTextExists(
    rule: ComposeTestRule,
    text: String,
    substring: Boolean = false,
    timeoutMs: Long = 15_000L
  ) {
    try {
      rule.waitUntil(timeoutMs) {
        hasAnyNode(rule.onAllNodes(hasText(text, substring = substring), useUnmergedTree = true))
      }
    } catch (error: Throwable) {
      val tree = runCatching { rule.onRoot(useUnmergedTree = true).printToString() }.getOrElse { it.toString() }
      throw AssertionError("Timed out waiting for text='$text' (substring=$substring). Tree:\n$tree", error)
    }
  }

  private fun hasAnyNode(nodes: SemanticsNodeInteractionCollection): Boolean =
    nodes.fetchSemanticsNodes(atLeastOneRootRequired = false).isNotEmpty()

  fun snapshotFilePaths(dir: File): Set<String> =
    dir.listFiles()?.filter { it.isFile }?.mapTo(mutableSetOf()) { it.absolutePath }.orEmpty()

  fun newFilesSince(dir: File, beforePaths: Set<String>): List<File> =
    dir.listFiles()?.filter { it.isFile && it.absolutePath !in beforePaths }.orEmpty()

  fun isValidJpegHeader(header: ByteArray): Boolean =
    header.size >= 3 &&
      header[0] == 0xFF.toByte() &&
      header[1] == 0xD8.toByte() &&
      header[2] == 0xFF.toByte()

  fun isValidTiffHeader(header: ByteArray): Boolean {
    if (header.size < 4) return false
    val littleEndian =
      header[0] == 0x49.toByte() &&
        header[1] == 0x49.toByte() &&
        header[2] == 0x2A.toByte() &&
        header[3] == 0x00.toByte()
    val bigEndian =
      header[0] == 0x4D.toByte() &&
        header[1] == 0x4D.toByte() &&
        header[2] == 0x00.toByte() &&
        header[3] == 0x2A.toByte()
    return littleEndian || bigEndian
  }

  fun readHeader(resolver: ContentResolver, uri: Uri, byteCount: Int = 4): ByteArray =
    resolver.openInputStream(uri)?.use { stream ->
      val buf = ByteArray(byteCount)
      val read = stream.read(buf)
      if (read <= 0) ByteArray(0) else buf.copyOf(read)
    } ?: ByteArray(0)

  fun queryFeralCameraMedia(resolver: ContentResolver, minDateAddedSec: Long): List<SavedMediaRow> {
    val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    } else {
      MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    }
    val projection = arrayOf(
      MediaStore.MediaColumns._ID,
      MediaStore.MediaColumns.DISPLAY_NAME,
      MediaStore.MediaColumns.MIME_TYPE,
      MediaStore.MediaColumns.SIZE
    )
    val selection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DATE_ADDED} >= ?"
    } else {
      "${MediaStore.MediaColumns.DATA} LIKE ? AND ${MediaStore.MediaColumns.DATE_ADDED} >= ?"
    }
    val args = arrayOf("%${PhotoStore.ALBUM}%", minDateAddedSec.toString())
    val rows = mutableListOf<SavedMediaRow>()
    resolver.query(collection, projection, selection, args, "${MediaStore.MediaColumns._ID} DESC")?.use { cursor ->
      val idCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
      val nameCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
      val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
      val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
      while (cursor.moveToNext()) {
        val id = cursor.getLong(idCol)
        rows += SavedMediaRow(
          id = id,
          uri = ContentUris.withAppendedId(collection, id),
          displayName = cursor.getString(nameCol).orEmpty(),
          mimeType = cursor.getString(mimeCol).orEmpty(),
          sizeBytes = cursor.getLong(sizeCol)
        )
      }
    }
    return rows
  }

  fun deleteMediaRows(resolver: ContentResolver, rows: List<SavedMediaRow>) {
    rows.forEach { row ->
      runCatching { resolver.delete(row.uri, null, null) }
    }
  }
}
