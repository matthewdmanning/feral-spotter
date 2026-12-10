package feralspotter.camera.app

import feralspotter.camera.core.SubjectRegion
import feralspotter.camera.core.ViewZoom

/** The subject region a long press meters on. Pure, so a JVM test runs it. */
object SubjectBox {
  /** Half the side of the box on screen, as a fraction of the view. */
  const val HALF_SIZE = 0.1

  /**
   * A square region around a press at ([x], [y]) on screen, in preview
   * fractions, kept inside the preview.
   *
   * setSubjectRegion takes preview fractions, which a view zoom does not move.
   * So the press is mapped through [zoom], as CameraSessionController.focus
   * maps a tap, and the box shrinks with the zoom to cover what the finger
   * covers on screen.
   */
  fun around(x: Double, y: Double, zoom: ViewZoom = ViewZoom.initial()): SubjectRegion {
    val centreX = zoom.previewFraction(x.toFloat()).toDouble()
    val centreY = zoom.previewFraction(y.toFloat()).toDouble()
    val half = HALF_SIZE / zoom.scale
    val size = half * 2
    val left = (centreX - half).coerceIn(0.0, 1.0 - size)
    val top = (centreY - half).coerceIn(0.0, 1.0 - size)
    return SubjectRegion(left, top, size, size)
  }
}
