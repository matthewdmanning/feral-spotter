package feralspotter.camera.app

import android.Manifest
import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.GrantPermissionRule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeFalse
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * End-to-end camera + DNG tests that require real physical sensor hardware.
 * Emulators advertise RAW capability but fail DngCreator with missing
 * CalibrationIlluminant1 metadata, so these checks are skipped on emulators and
 * enforced on physical devices (e.g. Pixel 7).
 */
@RunWith(AndroidJUnit4::class)
class PhysicalDeviceDngTest {

  @get:Rule(order = 0)
  val cameraPermission: GrantPermissionRule =
    GrantPermissionRule.grant(Manifest.permission.CAMERA)

  @get:Rule(order = 1)
  val composeRule = createAndroidComposeRule<MainActivity>()

  private val context: Context
    get() = ApplicationProvider.getApplicationContext()

  @Before
  fun requirePhysicalRawHardware() {
    assumeFalse(
      "Skipping physical-device DNG capture test on Android emulator",
      DeviceTestSupport.isEmulator()
    )
    assumeTrue(
      "Back camera does not advertise Camera2 RAW capability",
      DeviceTestSupport.backCameraSupportsRaw(context)
    )
  }

  @Test
  fun fineDetailCaptureProducesValidDngAndSavesPairToMediaStore() {
    val shutterText = context.getString(R.string.shutter)
    val settingsText = context.getString(R.string.settings)
    val fineDetailText = context.getString(R.string.field_condition_fine_detail)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)
    val saveText = context.getString(R.string.save)
    val rawAttachedText = context.getString(R.string.raw_attached)
    val maxQualityText = context.getString(R.string.capture_mode_maximize_quality)
    val savedBannerText = context.getString(R.string.saved)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)

    // Enable diagnostics BEFORE choosing Fine detail so the rebind emits session_bound.
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(fineDetailText).performClick()
    composeRule.onNodeWithText(doneText).performClick()

    DeviceTestSupport.waitUntilTextExists(
      composeRule,
      "field_condition=fine_detail",
      substring = true
    )
    DeviceTestSupport.waitUntilTextExists(
      composeRule,
      "field_output_format=raw_jpeg",
      substring = true
    )

    val startSec = System.currentTimeMillis() / 1000L - 5L
    composeRule.onNodeWithContentDescription(shutterText).performClick()

    DeviceTestSupport.waitUntilTextExists(composeRule, saveText, timeoutMs = 20_000L)
    composeRule.onNodeWithText(rawAttachedText).assertIsDisplayed()
    composeRule.onNodeWithText(maxQualityText, substring = true).assertIsDisplayed()

    val resolver = context.contentResolver
    var insertedRows = emptyList<SavedMediaRow>()
    try {
      composeRule.onNodeWithText(saveText).performClick()
      DeviceTestSupport.waitUntilTextExists(composeRule, savedBannerText, timeoutMs = 15_000L)
      composeRule.onNodeWithText(doneText).assertIsDisplayed()

      insertedRows = DeviceTestSupport.queryFeralCameraMedia(resolver, startSec)
      val jpegRow = insertedRows.firstOrNull { it.mimeType == PhotoStore.MIME_JPEG }
      val dngRow = insertedRows.firstOrNull { it.mimeType == PhotoStore.MIME_DNG }

      assertNotNull("Expected saved JPEG in MediaStore under Pictures/FeralCamera", jpegRow)
      assertNotNull("Expected saved DNG (image/x-adobe-dng) in MediaStore", dngRow)
      assertTrue("Saved JPEG must be non-empty", jpegRow!!.sizeBytes > 0L)
      assertTrue("Saved DNG must be non-empty", dngRow!!.sizeBytes > 0L)
      assertEquals(
        "JPEG and DNG must share the same base filename",
        jpegRow.displayName.removeSuffix(".jpg"),
        dngRow.displayName.removeSuffix(".dng")
      )

      val dngHeader = DeviceTestSupport.readHeader(resolver, dngRow.uri)
      assertTrue(
        "Saved DNG must begin with a valid TIFF/DNG magic header",
        DeviceTestSupport.isValidTiffHeader(dngHeader)
      )

      composeRule.onNodeWithText(doneText).performClick()
      DeviceTestSupport.waitUntilTextExists(composeRule, settingsText, timeoutMs = 10_000L)
    } finally {
      DeviceTestSupport.deleteMediaRows(resolver, insertedRows)
    }
  }

  @Test
  fun lowLightCaptureAttachesDngAndDiscardRemovesBothCachedFiles() {
    val shutterText = context.getString(R.string.shutter)
    val settingsText = context.getString(R.string.settings)
    val lowLightText = context.getString(R.string.field_condition_low_light)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)
    val discardText = context.getString(R.string.discard)
    val rawAttachedText = context.getString(R.string.raw_attached)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)

    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(lowLightText).performClick()
    composeRule.onNodeWithText(doneText).performClick()

    DeviceTestSupport.waitUntilTextExists(
      composeRule,
      "field_condition=low_light",
      substring = true
    )

    val storage = CaptureStorage(context)
    val jpegsBefore = DeviceTestSupport.snapshotFilePaths(storage.jpegDirectory)
    val rawsBefore = DeviceTestSupport.snapshotFilePaths(storage.rawDirectory)

    composeRule.onNodeWithContentDescription(shutterText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, discardText, timeoutMs = 20_000L)
    composeRule.onNodeWithText(rawAttachedText).assertIsDisplayed()

    val createdJpegs = DeviceTestSupport.newFilesSince(storage.jpegDirectory, jpegsBefore)
    val createdRaws = DeviceTestSupport.newFilesSince(storage.rawDirectory, rawsBefore)
    assertTrue("Expected a cached JPEG", createdJpegs.isNotEmpty())
    assertTrue("Expected a non-empty cached DNG", createdRaws.any { it.length() > 0L })

    composeRule.onNodeWithText(discardText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, settingsText, timeoutMs = 10_000L)

    composeRule.waitUntil(5_000L) {
      createdJpegs.none { it.exists() } && createdRaws.none { it.exists() && it.length() > 0L }
    }
  }
}
