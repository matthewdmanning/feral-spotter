package feralspotter.camera.app

/** BitmapFactory sampling for the review preview. Pure, so a JVM test runs it. */
object DecodeSampling {
  /**
   * The smallest power-of-two inSampleSize that brings the long edge to at
   * most [maxEdge]. BitmapFactory divides each edge by it.
   */
  fun sampleSize(width: Int, height: Int, maxEdge: Int): Int {
    val longEdge = maxOf(width, height)
    var sample = 1
    while (longEdge / sample > maxEdge) sample *= 2
    return sample
  }
}
