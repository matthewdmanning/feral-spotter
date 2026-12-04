package feralspotter.camera.core

/**
 * What a CameraSessionController reports to its host. The host decides where
 * each report goes: the Expo view forwards them as React Native events, and
 * the standalone app shows them on screen.
 *
 * Every call arrives on the main thread.
 */
interface CameraSessionListener {
  /** A session bound. The fields name the requested tuning and the running mode. */
  fun onReady(fields: Map<String, Any>)

  /** The provider or a bind failed. */
  fun onError(message: String)

  /**
   * A session diagnostic. Sent only while the controller's `diagnostics` flag
   * is on, so a normal run reports nothing here.
   */
  fun onDiagnostic(fields: Map<String, Any>)

  /** The view zoom changed, such as during a pinch. */
  fun onViewZoomChanged(zoom: ViewZoom) {}
}

/** How one capture ended. Exactly one method is called, on the main thread. */
interface CaptureResultCallback {
  fun onCaptured(photo: CapturedPhoto)

  /** [code] is one of the `ERR_` codes in CaptureErrorCodes. */
  fun onFailed(code: String, message: String?, cause: Throwable?)
}

/** The capture error codes. The Expo seam passes them to JavaScript unchanged. */
object CaptureErrorCodes {
  const val NOT_READY = "ERR_CAMERA_NOT_READY"
  const val CAPTURE_FAILED = "ERR_CAPTURE_FAILED"
  const val NO_DIMENSIONS = "ERR_CAPTURE_NO_DIMENSIONS"
}

/** A region of the preview in fractions of the view, as a subject detector reports it. */
data class SubjectRegion(
  val x: Double,
  val y: Double,
  val width: Double,
  val height: Double
)
