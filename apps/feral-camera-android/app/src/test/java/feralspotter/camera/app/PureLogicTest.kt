package feralspotter.camera.app

import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Test

class PhotoFileNamesTest {
  private val utc = TimeZone.getTimeZone("UTC")

  @Test
  fun baseNameIsTheCaptureTimeInTheGivenZone() {
    // 2026-12-04T16:30:05Z
    assertEquals("FeralCamera_20261204_163005", PhotoFileNames.baseName(1_796_401_805_000L, utc))
  }

  @Test
  fun jpegAndDngShareTheBaseName() {
    assertEquals("FeralCamera_x.jpg", PhotoFileNames.jpeg("FeralCamera_x"))
    assertEquals("FeralCamera_x.dng", PhotoFileNames.dng("FeralCamera_x"))
  }
}

class CacheSweepTest {
  private val now = 10L * CacheSweep.MAX_AGE_MS

  @Test
  fun keepsFilesYoungerThanTheMaxAge() {
    val entries = listOf(
      CacheSweep.Entry("fresh", now - 1),
      CacheSweep.Entry("edge", now - CacheSweep.MAX_AGE_MS)
    )
    assertEquals(emptyList<String>(), CacheSweep.expired(entries, now))
  }

  @Test
  fun deletesFilesOlderThanTheMaxAge() {
    val entries = listOf(
      CacheSweep.Entry("old", now - CacheSweep.MAX_AGE_MS - 1),
      CacheSweep.Entry("fresh", now)
    )
    assertEquals(listOf("old"), CacheSweep.expired(entries, now))
  }
}

class CameraSettingsTest {
  @Test
  fun flashCyclesAutoOnOff() {
    assertEquals(Flash.ON, Flash.AUTO.next())
    assertEquals(Flash.OFF, Flash.ON.next())
    assertEquals(Flash.AUTO, Flash.OFF.next())
  }

  @Test
  fun lensFlips() {
    assertEquals(Lens.FRONT, Lens.BACK.flipped())
    assertEquals(Lens.BACK, Lens.FRONT.flipped())
  }

  @Test
  // Pins the product defaults so a change to them is deliberate. They were
  // chosen to match the React Native app (flash: src/features/camera-control/
  // hooks/useCapturedPhotoWorkflow.tsx); this test cannot see that file.
  fun defaultsArePinned() {
    val settings = CameraSettings()
    assertEquals(Lens.BACK, settings.lens)
    assertEquals(Flash.AUTO, settings.flash)
    assertEquals(null, settings.fieldCondition)
    assertEquals(true, settings.maxDetail)
    assertEquals(true, settings.motionPriority)
    assertEquals(false, settings.subjectMetering)
    assertEquals(false, settings.diagnostics)
  }
}

class SubjectBoxTest {
  @Test
  fun centresTheBoxOnThePoint() {
    val region = SubjectBox.around(0.5, 0.5)
    assertEquals(0.4, region.x, 1e-9)
    assertEquals(0.4, region.y, 1e-9)
    assertEquals(0.2, region.width, 1e-9)
    assertEquals(0.2, region.height, 1e-9)
  }

  @Test
  fun keepsTheBoxInsideTheView() {
    val topLeft = SubjectBox.around(0.0, 0.0)
    assertEquals(0.0, topLeft.x, 1e-9)
    assertEquals(0.0, topLeft.y, 1e-9)
    val bottomRight = SubjectBox.around(1.0, 1.0)
    assertEquals(0.8, bottomRight.x, 1e-9)
    assertEquals(0.8, bottomRight.y, 1e-9)
  }
}

class DiagnosticLineTest {
  @Test
  fun putsTheEventFirst() {
    assertEquals(
      "capture_saved file_bytes=10 axes_swapped=true",
      DiagnosticLine.format(
        linkedMapOf("event" to "capture_saved", "file_bytes" to 10, "axes_swapped" to true)
      )
    )
  }

  @Test
  fun anEventWithoutFieldsIsJustItsName() {
    assertEquals("session_unbound", DiagnosticLine.format(mapOf("event" to "session_unbound")))
  }
}
