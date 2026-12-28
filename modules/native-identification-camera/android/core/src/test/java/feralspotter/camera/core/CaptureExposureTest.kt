package feralspotter.camera.core

import org.junit.Assert.assertEquals
import org.junit.Test

class CaptureExposureTest {
  @Test
  fun reportsExposureInWholeMicroseconds() {
    assertEquals(
      mapOf("exposure_time_us" to "33333", "iso" to "800"),
      CaptureExposure.of(1.0 / 30, 800)
    )
    assertEquals("125", CaptureExposure.of(1.0 / 8000, 100)["exposure_time_us"])
  }

  @Test
  fun leavesOutWhatTheFileDoesNotCarry() {
    assertEquals(emptyMap<String, String>(), CaptureExposure.of(0.0, 0))
    assertEquals(mapOf("iso" to "100"), CaptureExposure.of(0.0, 100))
    assertEquals(mapOf("exposure_time_us" to "10000"), CaptureExposure.of(0.01, 0))
  }

  @Test
  fun leavesOutAnIsoTooHighForExif() {
    assertEquals(mapOf("exposure_time_us" to "10000"), CaptureExposure.of(0.01, 65_535))
  }
}
