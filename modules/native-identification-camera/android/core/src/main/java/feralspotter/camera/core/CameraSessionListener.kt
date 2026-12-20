package feralspotter.camera.core

/**
 * What a CameraSessionController reports to its host. The host decides where
 * each report goes.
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

  /**
   * The conditions this camera can run changed after the last ready event: the
   * extensions manager settled late, or a bind failed. [names] are
   * `FieldCondition.telemetryName` values. Hosts that do not show a selector
   * can ignore it.
   */
  fun onAvailableFieldConditions(names: List<String>) {}

  /** The view zoom changed, such as during a pinch. */
  fun onViewZoomChanged(zoom: ViewZoom) {}
}

/** How one capture ended. Exactly one method is called, on the main thread. */
interface CaptureResultCallback {
  fun onCaptured(photo: CapturedPhoto)

  /** [code] is one of the `ERR_` codes in CaptureErrorCodes. */
  fun onFailed(code: String, message: String?, cause: Throwable?)
}

/** The capture error codes. Hosts may pass them on unchanged; keep them stable. */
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
