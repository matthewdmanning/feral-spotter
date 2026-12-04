package feralspotter.camera.core

import org.junit.Assert.assertEquals
import org.junit.Test

class PhotoDimensionsTest {
  @Test
  fun normalOrientationKeepsStoredAxes() {
    assertEquals(PhotoDimensions(4000, 3000, false), PhotoDimensions.of(4000, 3000, 1))
  }

  @Test
  fun undefinedOrientationKeepsStoredAxes() {
    assertEquals(PhotoDimensions(4000, 3000, false), PhotoDimensions.of(4000, 3000, 0))
  }

  @Test
  fun quarterTurnsSwapAxes() {
    for (orientation in listOf(5, 6, 7, 8)) {
      assertEquals(
        "orientation $orientation",
        PhotoDimensions(3000, 4000, true),
        PhotoDimensions.of(4000, 3000, orientation)
      )
    }
  }

  @Test
  fun halfTurnAndMirrorsKeepAxes() {
    for (orientation in listOf(2, 3, 4)) {
      assertEquals(
        "orientation $orientation",
        PhotoDimensions(4000, 3000, false),
        PhotoDimensions.of(4000, 3000, orientation)
      )
    }
  }
}
