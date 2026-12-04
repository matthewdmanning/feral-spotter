package feralspotter.camera.app

import feralspotter.camera.core.SubjectRegion

/** The subject region a long press meters on. Pure, so a JVM test runs it. */
object SubjectBox {
  /** Half the side of the box, as a fraction of the view. */
  const val HALF_SIZE = 0.1

  /** A square region centred on the point, kept inside the view. */
  fun around(x: Double, y: Double): SubjectRegion {
    val size = HALF_SIZE * 2
    val left = (x - HALF_SIZE).coerceIn(0.0, 1.0 - size)
    val top = (y - HALF_SIZE).coerceIn(0.0, 1.0 - size)
    return SubjectRegion(left, top, size, size)
  }
}
