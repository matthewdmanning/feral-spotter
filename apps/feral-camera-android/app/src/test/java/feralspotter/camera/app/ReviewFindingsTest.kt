package feralspotter.camera.app

import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalZeroShutterLag
import androidx.camera.core.ImageCapture
import feralspotter.camera.core.CaptureErrorCodes
import feralspotter.camera.core.CaptureTuning
import feralspotter.camera.core.ViewZoom
import feralspotter.camera.core.CapturedPhoto
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BackDuringSaveTest {
  @Test
  fun backKeepsTheReviewUntilSavingFinishes() {
    val photo = CapturedPhoto(File("capture.jpg"), null, 100, 100, "maximize_quality", emptyMap())
    val saving = CameraUiState(screen = Screen.Review(photo, SaveState.Saving))
    assertEquals(saving, saving.afterBackToCamera())
    val failed = saving.copy(screen = Screen.Review(photo, SaveState.Failed))
    assertEquals(Screen.Camera, failed.afterBackToCamera().screen)
  }
}

class SubjectBoxZoomTest {
  private val zoomedTwice = ViewZoom.initial().scaledBy(2f)

  @Test
  fun aPressWhileZoomedMetersThePointUnderTheFinger() {
    // At 2x, 0.9 across the screen shows 0.7 across the preview.
    val region = SubjectBox.around(0.9, 0.5, zoomedTwice)
    assertEquals(0.7, region.x + region.width / 2, 1e-6)
    assertEquals(0.5, region.y + region.height / 2, 1e-6)
  }

  @Test
  fun theBoxShrinksWithTheZoom() {
    val region = SubjectBox.around(0.5, 0.5, zoomedTwice)
    assertEquals(0.1, region.width, 1e-6)
    assertEquals(0.1, region.height, 1e-6)
  }
}

class FirstFreeNameTest {
  @Test
  fun keepsTheNameWhenItIsFree() {
    assertEquals("FeralCamera_x", PhotoFileNames.firstFree("FeralCamera_x") { false })
  }

  @Test
  fun countsUpPastTakenNames() {
    val taken = setOf("FeralCamera_x", "FeralCamera_x_1")
    assertEquals("FeralCamera_x_2", PhotoFileNames.firstFree("FeralCamera_x") { it in taken })
  }
}

class DecodeSamplingTest {
  @Test
  fun smallPhotosDecodeAtFullSize() {
    assertEquals(1, DecodeSampling.sampleSize(2048, 1536, 2048))
  }

  @Test
  fun aTwelveMegapixelPhotoIsHalved() {
    // 4000 px long edge: 2000 at sample 2 fits under 2048.
    assertEquals(2, DecodeSampling.sampleSize(4000, 3000, 2048))
  }

  @Test
  fun theLongEdgeNeverExceedsTheLimit() {
    for (edge in listOf(2049, 4096, 4097, 8160, 12000)) {
      val sample = DecodeSampling.sampleSize(edge, edge / 2, 2048)
      assertTrue("edge $edge sample $sample", edge / sample <= 2048)
      assertTrue("edge $edge sample $sample is too coarse", sample == 1 || edge / (sample / 2) > 2048)
    }
  }
}

class UserErrorTest {
  @Test
  fun notReadyHasItsOwnMessage() {
    assertEquals(UserError.NOT_READY, UserError.fromCaptureCode(CaptureErrorCodes.NOT_READY))
  }

  @Test
  fun otherCodesAreAFailedCapture() {
    assertEquals(UserError.CAPTURE_FAILED, UserError.fromCaptureCode(CaptureErrorCodes.CAPTURE_FAILED))
    assertEquals(UserError.CAPTURE_FAILED, UserError.fromCaptureCode(CaptureErrorCodes.NO_DIMENSIONS))
    assertEquals(UserError.CAPTURE_FAILED, UserError.fromCaptureCode("ERR_SOMETHING_NEW"))
  }
}

class CaptureModeLabelTest {
  // UserLabels matches the core's mode names as strings. A renamed core name
  // would fall through to the default label, so two modes would share one.
  @OptIn(ExperimentalZeroShutterLag::class)
  @Test
  fun eachCoreCaptureModeHasItsOwnLabel() {
    val modes = listOf(
      ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG,
      ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY,
      ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
    )
    val labels = modes.map { UserLabels.captureMode(CaptureTuning.captureModeName(it)) }
    assertEquals(modes.size, labels.toSet().size)
  }
}
