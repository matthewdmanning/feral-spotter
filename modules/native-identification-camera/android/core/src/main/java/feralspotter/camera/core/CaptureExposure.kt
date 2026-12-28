package feralspotter.camera.core

import kotlin.math.roundToLong

/**
 * The exposure one saved photo was taken with, for its capture settings. The
 * values come from the JPEG's own EXIF block, so they describe the frame that
 * was saved, whichever capture mode produced it.
 *
 * It takes plain numbers so it runs in a plain JVM unit test.
 */
object CaptureExposure {
  /** EXIF stores ISO in 16 bits; the top value means "this or higher", not a reading. */
  private const val ISO_OVERFLOW = 65_535

  /**
   * A value the file does not carry (zero or less) is left out: no value here
   * could stand for it.
   */
  fun of(exposureSeconds: Double, iso: Int): Map<String, String> = buildMap {
    val exposureUs = if (exposureSeconds > 0) (exposureSeconds * 1_000_000).roundToLong() else 0L
    if (exposureUs > 0) put("exposure_time_us", exposureUs.toString())
    if (iso in 1 until ISO_OVERFLOW) put("iso", iso.toString())
  }
}
