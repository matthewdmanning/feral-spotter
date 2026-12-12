package feralspotter.camera.app

import android.Manifest
import android.content.Context
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.click
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pinch
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.GrantPermissionRule
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Instrumented UI, gesture, and CameraX session tests running on MainActivity.
 */
@RunWith(AndroidJUnit4::class)
class CameraUiAndGestureInstrumentedTest {

  @get:Rule(order = 0)
  val cameraPermission: GrantPermissionRule =
    GrantPermissionRule.grant(Manifest.permission.CAMERA)

  @get:Rule(order = 1)
  val composeRule = createAndroidComposeRule<MainActivity>()

  private val context: Context
    get() = ApplicationProvider.getApplicationContext()

  @Test
  fun pinchZoomTapFocusAndSubjectMeteringCoexistOnPreview() {
    val settingsText = context.getString(R.string.settings)
    val subjectMeteringText = context.getString(R.string.subject_metering)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)

    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(subjectMeteringText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(doneText).performClick()
    composeRule.waitForIdle()

    // Inject two-finger pinch in the lower preview region (below DiagnosticsOverlay).
    composeRule.onRoot().performTouchInput {
      val y = height * 0.72f
      pinch(
        start0 = Offset(width * 0.42f, y),
        end0 = Offset(width * 0.15f, y),
        start1 = Offset(width * 0.58f, y),
        end1 = Offset(width * 0.85f, y),
        durationMillis = 300L
      )
    }

    DeviceTestSupport.waitUntilTextExists(composeRule, "pinch_ended", substring = true)
    DeviceTestSupport.waitUntilTextExists(composeRule, "sensor_zoom_ratio=1.0", substring = true)

    // Tap to focus in the lower preview area.
    composeRule.onRoot().performTouchInput {
      click(Offset(width * 0.5f, height * 0.72f))
    }
    DeviceTestSupport.waitUntilTextExists(composeRule, "focus_requested accepted=true", substring = true)
    DeviceTestSupport.waitUntilTextExists(composeRule, "focus_completed owner=tap", substring = true)

    // Real-time long press for subject metering (GestureDetector uses uptimeMillis timers).
    DeviceTestSupport.longPressOnPreview(composeRule, relativeX = 0.5f, relativeY = 0.72f)
    DeviceTestSupport.waitUntilTextExists(composeRule, "focus_completed owner=subject", substring = true)
  }

  @Test
  fun diagnosticsOverlayNeverPushesBottomBarOffScreen() {
    val shutterText = context.getString(R.string.shutter)
    val switchLensText = context.getString(R.string.switch_lens)
    val settingsText = context.getString(R.string.settings)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)

    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(doneText).performClick()

    // Flip lens back and forth to fill the 8-line DiagnosticsOverlay buffer with session events.
    repeat(4) { expectedBind ->
      composeRule.onNodeWithText(switchLensText).performClick()
      DeviceTestSupport.waitUntilTextExists(
        composeRule,
        "bind_count=${expectedBind + 2}",
        substring = true
      )
    }

    val rootBounds = composeRule.onRoot().getUnclippedBoundsInRoot()
    val shutterBounds = composeRule.onNodeWithContentDescription(shutterText).getUnclippedBoundsInRoot()
    val switchBounds = composeRule.onNodeWithText(switchLensText).getUnclippedBoundsInRoot()

    composeRule.onNodeWithContentDescription(shutterText).assertIsDisplayed()
    composeRule.onNodeWithText(switchLensText).assertIsDisplayed()
    assertTrue(
      "Shutter (${shutterBounds.bottom}) must stay inside root (${rootBounds.bottom})",
      shutterBounds.bottom <= rootBounds.bottom
    )
    assertTrue(
      "Switch camera (${switchBounds.bottom}) must stay inside root (${rootBounds.bottom})",
      switchBounds.bottom <= rootBounds.bottom
    )
  }
}
