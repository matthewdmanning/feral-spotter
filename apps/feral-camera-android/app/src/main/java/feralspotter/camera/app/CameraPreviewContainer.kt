package feralspotter.camera.app

import android.annotation.SuppressLint
import android.content.Context
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.ViewGroup
import android.widget.FrameLayout
import feralspotter.camera.core.CameraSessionController

/**
 * Hosts the controller's preview and zoom label, and turns touches into
 * camera actions: pinch zooms the view, a tap focuses, and a long press meters
 * on a subject region around the finger when subject metering is on.
 *
 * The controller's views outlive this container when Compose recreates it, so
 * they are detached from any earlier parent first.
 */
@SuppressLint("ViewConstructor")
class CameraPreviewContainer(
  context: Context,
  private val controller: CameraSessionController
) : FrameLayout(context) {

  // Quick scale (double tap and drag) would also feed the tap detector a long
  // press, so only a two-finger pinch zooms.
  private val scaleDetector = ScaleGestureDetector(context, controller.scaleGestureListener).apply {
    isQuickScaleEnabled = false
  }

  private val tapDetector = GestureDetector(
    context,
    object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(event: MotionEvent): Boolean = true

      override fun onSingleTapUp(event: MotionEvent): Boolean {
        if (width <= 0 || height <= 0) return false
        controller.focus((event.x / width).toDouble(), (event.y / height).toDouble())
        return true
      }

      override fun onLongPress(event: MotionEvent) {
        if (width <= 0 || height <= 0 || scaleDetector.isInProgress) return
        controller.setSubjectRegion(
          SubjectBox.around(
            (event.x / width).toDouble(),
            (event.y / height).toDouble(),
            controller.viewZoom
          )
        )
      }
    }
  )

  init {
    val preview = controller.previewView
    val label = controller.zoomLabel
    (preview.parent as? ViewGroup)?.removeView(preview)
    (label.parent as? ViewGroup)?.removeView(label)

    addView(preview, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    val margin = (CameraSessionController.ZOOM_LABEL_MARGIN_DP * resources.displayMetrics.density)
      .toInt()
    addView(
      label,
      LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
        gravity = Gravity.START or Gravity.CENTER_VERTICAL
        marginStart = margin
      }
    )
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    scaleDetector.onTouchEvent(event)
    // A pinch is not also a tap or a long press.
    if (!scaleDetector.isInProgress) tapDetector.onTouchEvent(event)
    return true
  }

  // Claim every touch here, so the PreviewView child never consumes one.
  override fun onInterceptTouchEvent(event: MotionEvent): Boolean = true
}
