package feralspotter.camera.core

/**
 * The size of a saved photo as a viewer that honours EXIF orientation shows
 * it. The stored pixels are unrotated, so a quarter-turn orientation swaps the
 * axes.
 *
 * The orientation values are the EXIF numbers (1 to 8), which equal
 * android.media.ExifInterface's ORIENTATION_ constants. They are written out
 * so this class runs in a plain JVM unit test.
 */
data class PhotoDimensions(
  val width: Int,
  val height: Int,
  val axesSwapped: Boolean
) {
  companion object {
    const val ORIENTATION_TRANSPOSE = 5
    const val ORIENTATION_ROTATE_90 = 6
    const val ORIENTATION_TRANSVERSE = 7
    const val ORIENTATION_ROTATE_270 = 8

    fun isQuarterTurn(exifOrientation: Int): Boolean = when (exifOrientation) {
      ORIENTATION_ROTATE_90, ORIENTATION_ROTATE_270 -> true
      ORIENTATION_TRANSPOSE, ORIENTATION_TRANSVERSE -> true
      else -> false
    }

    fun of(storedWidth: Int, storedHeight: Int, exifOrientation: Int): PhotoDimensions {
      val swapped = isQuarterTurn(exifOrientation)
      return PhotoDimensions(
        width = if (swapped) storedHeight else storedWidth,
        height = if (swapped) storedWidth else storedHeight,
        axesSwapped = swapped
      )
    }
  }
}
