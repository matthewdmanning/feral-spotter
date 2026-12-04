package feralspotter.camera.core

import java.io.File

/**
 * One saved capture. [jpegFile] is the photo; [rawFile] is the DNG a RAW+JPEG
 * capture wrote beside it, if any. Both live in the controller's capture
 * directories until the host moves or deletes them.
 */
data class CapturedPhoto(
  val jpegFile: File,
  val rawFile: File?,
  /** Width as a viewer that honours EXIF orientation shows it. */
  val width: Int,
  val height: Int,
  /** The CameraX capture mode that ran, by name. */
  val captureMode: String,
  /** What CaptureSettings reported, plus the delivered format and output size. */
  val captureSettings: Map<String, String>
) {
  /**
   * The photo as a plain map. A host that sends results across a bridge uses
   * these keys; keep them stable, because a host may publish them as a
   * contract.
   */
  fun toResultMap(): Map<String, Any> {
    val result = mutableMapOf<String, Any>(
      "uri" to android.net.Uri.fromFile(jpegFile).toString(),
      "width" to width,
      "height" to height,
      "captureMode" to captureMode,
      "captureSettings" to captureSettings
    )
    if (rawFile != null) result["rawUri"] = android.net.Uri.fromFile(rawFile).toString()
    return result
  }
}
