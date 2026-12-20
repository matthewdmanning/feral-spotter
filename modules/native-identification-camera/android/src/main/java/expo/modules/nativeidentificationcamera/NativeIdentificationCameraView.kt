package expo.modules.nativeidentificationcamera

import android.annotation.SuppressLint
import android.content.Context
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import feralspotter.camera.core.CameraSessionController
import feralspotter.camera.core.CameraSessionListener
import feralspotter.camera.core.CaptureResultCallback
import feralspotter.camera.core.CapturedPhoto
import feralspotter.camera.core.FieldCondition
import feralspotter.camera.core.SubjectRegion
import feralspotter.camera.core.ViewZoom

/**
 * The Android half of the camera seam. The CameraX session lives in
 * CameraSessionController (`android/core/`), which the standalone Android
 * camera app shares. This view adapts it to Expo: props, events, the capture
 * promise, and the React Native layout and touch fixes below.
 *
 * Captured-photo state, upload, gallery save and analytics belong to the React
 * Native layer.
 */
@SuppressLint("ViewConstructor")
class NativeIdentificationCameraView(
  context: Context,
  appContext: AppContext
) : ExpoView(context, appContext) {
  val onCameraReady by EventDispatcher()
  val onCameraError by EventDispatcher()

  /**
   * Session diagnostics for a profiling or test-drive run. The view does not
   * talk to an analytics SDK: it reports what the session did and the React
   * Native layer decides whether that reaches PostHog, so there is one consent
   * gate and one distinct id rather than a second, native set of both.
   */
  val onCameraDiagnostic by EventDispatcher()

  /** The conditions the camera can run changed after the last ready event. */
  val onCameraFieldConditions by EventDispatcher()

  /** The preview zoom crossed 1x: `zoomed` is true while it is magnified. */
  val onCameraZoomChange by EventDispatcher()

  // What the last zoom event said, so only a crossing of 1x is reported and not
  // every step of a pinch.
  private var reportedZoomed = false

  private val controller = CameraSessionController(
    context = context,
    listener = object : CameraSessionListener {
      override fun onReady(fields: Map<String, Any>) = onCameraReady(fields)

      override fun onError(message: String) = onCameraError(mapOf("message" to message))

      override fun onDiagnostic(fields: Map<String, Any>) = onCameraDiagnostic(fields)

      override fun onAvailableFieldConditions(names: List<String>) =
        onCameraFieldConditions(mapOf("availableFieldConditions" to names))

      override fun onViewZoomChanged(zoom: ViewZoom) {
        if (zoom.isZoomed == reportedZoomed) return
        reportedZoomed = zoom.isZoomed
        onCameraZoomChange(mapOf("zoomed" to zoom.isZoomed))
      }
    },
    lifecycleOwner = { appContext.currentActivity as? LifecycleOwner }
  )

  private val previewView = controller.previewView
  private val zoomLabel = controller.zoomLabel

  private val scaleGestureDetector =
    ScaleGestureDetector(context, controller.scaleGestureListener)

  init {
    addView(previewView)
    addView(zoomLabel)
  }

  var isActive: Boolean
    get() = controller.isActive
    set(value) { controller.isActive = value }

  var position: String
    get() = controller.position
    set(value) { controller.position = value }

  var maxDetail: Boolean
    get() = controller.maxDetail
    set(value) { controller.maxDetail = value }

  var motionPriority: Boolean
    get() = controller.motionPriority
    set(value) { controller.motionPriority = value }

  var fieldCondition: FieldCondition?
    get() = controller.fieldCondition
    set(value) { controller.fieldCondition = value }

  var disableLowLightBoost: Boolean
    get() = controller.disableLowLightBoost
    set(value) { controller.disableLowLightBoost = value }

  var subjectMetering: Boolean
    get() = controller.subjectMetering
    set(value) { controller.subjectMetering = value }

  var pinchZoom: Boolean
    get() = controller.pinchZoom
    set(value) { controller.pinchZoom = value }

  /**
   * Driven by the `camera_performance_checks` setting. Off by default, so a
   * normal install reports nothing from here.
   */
  var diagnostics: Boolean
    get() = controller.diagnostics
    set(value) { controller.diagnostics = value }

  /**
   * React Native does not run Android's measure pass over children added with
   * addView, and it swallows the requestLayout that PreviewView raises when its
   * own surface child appears (React Native issue #17968). Both halves of that
   * have to be answered or the preview stays blank:
   *
   * - this flag makes expo-modules-core re-measure and re-lay-out the subtree
   *   after a requestLayout, inside the bounds Yoga gave this view;
   * - onLayout below measures the child before laying it out, so PreviewView's
   *   own SurfaceView gets a size on the very first pass.
   *
   * The blank preview on 2026-09-28 was a React Native layout fault, not this:
   * the view itself arrived 0 dp high. These two lines are still required,
   * because a child that is laid out but never measured has no size of its own
   * to give its SurfaceView.
   */
  override val shouldUseAndroidLayout: Boolean = true

  /**
   * Pinch to zoom. The detector has to be fed from this view, and this view has
   * to claim the gesture, because of how react-native-gesture-handler delivers
   * touches to a native view.
   *
   * Gesture.Native() drives RNGH's NativeViewGestureHandler, which sends events
   * with `view.onTouchEvent` and only once it has activated. It activates when
   * `onInterceptTouchEvent` returns true, or when the view reports isPressed.
   * ExpoView is a LinearLayout, so both were false: the handler stayed in BEGAN
   * and forwarded nothing. The detector used to sit on an OnTouchListener on
   * the child PreviewView, which that path cannot reach twice over, because
   * `onTouchEvent` neither descends to children nor invokes an OnTouchListener.
   * A pinch never reached the detector at all.
   *
   * Claiming from the first event gives the detector the whole stream.
   * Gesture.Simultaneous keeps the JavaScript tap-to-focus recognizer alive
   * beside it.
   */
  override fun onInterceptTouchEvent(event: MotionEvent): Boolean = pinchZoom

  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (!pinchZoom) return false
    scaleGestureDetector.onTouchEvent(event)
    return true
  }

  override fun onLayout(
    changed: Boolean,
    left: Int,
    top: Int,
    right: Int,
    bottom: Int
  ) {
    val width = right - left
    val height = bottom - top
    previewView.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
    )
    previewView.layout(0, 0, width, height)

    // The label sits at the left edge and mid-height, clear of the top bar and
    // the shutter row that React Native draws above this view.
    zoomLabel.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.AT_MOST),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.AT_MOST)
    )
    val labelLeft =
      (CameraSessionController.ZOOM_LABEL_MARGIN_DP * resources.displayMetrics.density).toInt()
    val labelTop = (height - zoomLabel.measuredHeight) / 2
    zoomLabel.layout(
      labelLeft,
      labelTop,
      labelLeft + zoomLabel.measuredWidth,
      labelTop + zoomLabel.measuredHeight
    )
  }

  /**
   * Applies whatever the last prop batch changed, as one session operation.
   * Called from the module's OnViewDidUpdateProps.
   */
  fun applyPendingConfiguration() = controller.applyPendingConfiguration()

  fun capture(options: NativeCaptureOptions, promise: Promise) {
    controller.capture(
      options.flashMode,
      object : CaptureResultCallback {
        override fun onCaptured(photo: CapturedPhoto) = promise.resolve(photo.toResultMap())

        override fun onFailed(code: String, message: String?, cause: Throwable?) =
          promise.reject(code, message, cause)
      }
    )
  }

  fun focus(normalizedX: Double, normalizedY: Double): Boolean =
    controller.focus(normalizedX, normalizedY)

  fun setSubjectRegion(region: NativeSubjectRegion?): Boolean =
    controller.setSubjectRegion(
      region?.let { SubjectRegion(it.x, it.y, it.width, it.height) }
    )

  override fun onDetachedFromWindow() {
    controller.release()
    super.onDetachedFromWindow()
  }
}
