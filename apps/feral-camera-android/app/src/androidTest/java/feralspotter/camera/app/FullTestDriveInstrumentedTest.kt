package feralspotter.camera.app

import android.Manifest
import android.app.Activity
import android.app.Instrumentation
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.espresso.intent.Intents
import androidx.test.espresso.intent.matcher.IntentMatchers.hasAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.GrantPermissionRule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Automated end-to-end test drive covering the UI/UX workflow and file transfer
 * across both emulator (JPEG fallback or virtual RAW) and physical hardware (JPEG + DNG).
 */
@RunWith(AndroidJUnit4::class)
class FullTestDriveInstrumentedTest {

  @get:Rule(order = 0)
  val cameraPermission: GrantPermissionRule =
    GrantPermissionRule.grant(Manifest.permission.CAMERA)

  @get:Rule(order = 1)
  val composeRule = createAndroidComposeRule<MainActivity>()

  private val context: Context
    get() = ApplicationProvider.getApplicationContext()

  @Test
  fun flashCycleFieldConditionsLensSwitchAndFastCaptureDiscardWorkflow() {
    val shutterText = context.getString(R.string.shutter)
    val settingsText = context.getString(R.string.settings)
    val switchLensText = context.getString(R.string.switch_lens)
    val flashAutoText = context.getString(R.string.flash_auto)
    val flashOnText = context.getString(R.string.flash_on)
    val flashOffText = context.getString(R.string.flash_off)
    val lowLightText = context.getString(R.string.field_condition_low_light)
    val distantMotionText = context.getString(R.string.field_condition_distant_motion)
    val fineDetailText = context.getString(R.string.field_condition_fine_detail)
    val noneText = context.getString(R.string.field_condition_none)
    val maxDetailText = context.getString(R.string.max_detail)
    val motionPriorityText = context.getString(R.string.motion_priority)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)
    val discardText = context.getString(R.string.discard)
    val fastCaptureText = context.getString(R.string.capture_mode_minimize_latency)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)
    composeRule.onNodeWithText(flashAutoText).assertIsDisplayed()
    composeRule.onNodeWithText(settingsText).assertIsDisplayed()
    composeRule.onNodeWithText(switchLensText).assertIsDisplayed()

    // Flash cycle: auto -> on -> off -> auto
    composeRule.onNodeWithText(flashAutoText).performClick()
    composeRule.onNodeWithText(flashOnText).assertIsDisplayed()
    composeRule.onNodeWithText(flashOnText).performClick()
    composeRule.onNodeWithText(flashOffText).assertIsDisplayed()
    composeRule.onNodeWithText(flashOffText).performClick()
    composeRule.onNodeWithText(flashAutoText).assertIsDisplayed()

    // Settings dialog: enable diagnostics BEFORE choosing Low light so rebind logs session_bound.
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(lowLightText).performClick()
    composeRule.onNodeWithText(doneText).performClick()

    composeRule.onNodeWithText(lowLightText).assertIsDisplayed()
    DeviceTestSupport.waitUntilTextExists(composeRule, "field_condition=low_light", substring = true)
    val expectedRawFormat = if (DeviceTestSupport.backCameraSupportsRaw(context)) "raw_jpeg" else "jpeg"
    DeviceTestSupport.waitUntilTextExists(
      composeRule,
      "field_output_format=$expectedRawFormat",
      substring = true
    )

    // Back -> Front -> Back lens switch
    composeRule.onNodeWithText(switchLensText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, "camera_position=front", substring = true)
    composeRule.onNodeWithText(switchLensText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, "camera_position=back", substring = true)

    // Distant motion field condition
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(distantMotionText).performClick()
    composeRule.onNodeWithText(doneText).performClick()
    composeRule.onNodeWithText(distantMotionText).assertIsDisplayed()
    DeviceTestSupport.waitUntilTextExists(composeRule, "capture_mode=zero_shutter_lag", substring = true)
    DeviceTestSupport.waitUntilTextExists(composeRule, "field_output_format=jpeg", substring = true)

    // Fine detail field condition
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(fineDetailText).performClick()
    composeRule.onNodeWithText(doneText).performClick()
    composeRule.onNodeWithText(fineDetailText).assertIsDisplayed()
    DeviceTestSupport.waitUntilTextExists(composeRule, "field_high_resolution_pool=true", substring = true)
    DeviceTestSupport.waitUntilTextExists(composeRule, "field_jpeg_quality=100", substring = true)

    // None + Fast capture (Max detail off, Motion priority off) on front camera
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(noneText).performClick()
    composeRule.onNodeWithText(maxDetailText).performClick()
    composeRule.onNodeWithText(motionPriorityText).performClick()
    composeRule.onNodeWithText(doneText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, "capture_mode=minimize_latency", substring = true)

    composeRule.onNodeWithText(switchLensText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, "camera_position=front", substring = true)

    val storage = CaptureStorage(context)
    val jpegsBefore = DeviceTestSupport.snapshotFilePaths(storage.jpegDirectory)
    val rawsBefore = DeviceTestSupport.snapshotFilePaths(storage.rawDirectory)

    composeRule.onNodeWithContentDescription(shutterText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, discardText, timeoutMs = 25_000L)
    composeRule.onNodeWithText(fastCaptureText, substring = true).assertIsDisplayed()

    val createdJpegs = DeviceTestSupport.newFilesSince(storage.jpegDirectory, jpegsBefore)
    val createdRaws = DeviceTestSupport.newFilesSince(storage.rawDirectory, rawsBefore)
    assertTrue("Capture should write a cached JPEG", createdJpegs.isNotEmpty())

    try {
      composeRule.onNodeWithText(discardText).performClick()
      DeviceTestSupport.waitUntilTextExists(composeRule, settingsText, timeoutMs = 10_000L)
      composeRule.waitUntil(5_000L) {
        createdJpegs.none { it.exists() }
      }
    } finally {
      createdJpegs.forEach { it.delete() }
      createdRaws.forEach { it.delete() }
    }
  }

  @Test
  fun captureShareSheetTransferSaveToMediaStoreAndDoneRetainsCache() {
    val shutterText = context.getString(R.string.shutter)
    val settingsText = context.getString(R.string.settings)
    val fineDetailText = context.getString(R.string.field_condition_fine_detail)
    val diagnosticsText = context.getString(R.string.diagnostics)
    val doneText = context.getString(R.string.done)
    val saveText = context.getString(R.string.save)
    val shareText = context.getString(R.string.share)
    val savedBannerText = context.getString(R.string.saved)
    val maxQualityText = context.getString(R.string.capture_mode_maximize_quality)
    val rawAttachedText = context.getString(R.string.raw_attached)

    DeviceTestSupport.waitUntilShutterReady(composeRule, context)

    // Enable diagnostics BEFORE choosing Fine detail so the resulting rebind logs session_bound.
    composeRule.onNodeWithText(settingsText).performClick()
    composeRule.onNodeWithText(diagnosticsText).performClick()
    composeRule.onNodeWithText(fineDetailText).performClick()
    composeRule.onNodeWithText(doneText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, "field_condition=fine_detail", substring = true)

    val storage = CaptureStorage(context)
    val jpegsBefore = DeviceTestSupport.snapshotFilePaths(storage.jpegDirectory)
    val rawsBefore = DeviceTestSupport.snapshotFilePaths(storage.rawDirectory)
    val startSec = System.currentTimeMillis() / 1000L - 5L
    val resolver = context.contentResolver
    var insertedRows = emptyList<SavedMediaRow>()

    composeRule.onNodeWithContentDescription(shutterText).performClick()
    DeviceTestSupport.waitUntilTextExists(composeRule, saveText, timeoutMs = 25_000L)
    composeRule.onNodeWithText(maxQualityText, substring = true).assertIsDisplayed()

    val rawAttached = runCatching {
      composeRule.onNodeWithText(rawAttachedText).assertIsDisplayed()
      true
    }.getOrDefault(false)
    if (!DeviceTestSupport.isEmulator() && DeviceTestSupport.backCameraSupportsRaw(context)) {
      assertTrue("Physical RAW device must attach a DNG under Fine detail", rawAttached)
    }

    val createdJpegs = DeviceTestSupport.newFilesSince(storage.jpegDirectory, jpegsBefore)
    val createdRaws = DeviceTestSupport.newFilesSince(storage.rawDirectory, rawsBefore)
    assertTrue("Expected a newly captured JPEG in cache/captures", createdJpegs.size == 1)
    assertTrue("Cached JPEG must be non-empty", createdJpegs.single().length() > 0L)

    try {
      // Verify Share constructs an ACTION_CHOOSER with readable FileProvider URIs
      Intents.init()
      try {
        Intents.intending(hasAction(Intent.ACTION_CHOOSER))
          .respondWith(Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null))

        composeRule.onNodeWithText(shareText).performClick()
        composeRule.waitForIdle()

        val chooserIntent = Intents.getIntents().firstOrNull { it.action == Intent.ACTION_CHOOSER }
        assertNotNull("Tapping Share must launch ACTION_CHOOSER", chooserIntent)
        val innerIntent = chooserIntent!!.extraIntent(Intent.EXTRA_INTENT)
        assertNotNull("Chooser must wrap inner share intent", innerIntent)
        assertTrue(
          "Share intent must grant read URI permission",
          (innerIntent!!.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0
        )
        assertEquals(
          if (rawAttached) Intent.ACTION_SEND_MULTIPLE else Intent.ACTION_SEND,
          innerIntent.action
        )

        val clipData = innerIntent.clipData
        assertNotNull("Share intent must attach ClipData for chooser URI grants", clipData)
        val expectedUriCount = if (rawAttached) 2 else 1
        assertEquals(expectedUriCount, clipData!!.itemCount)

        val authorityPrefix = "content://${context.packageName}.fileprovider/"
        val sharedJpegUri = clipData.getItemAt(0).uri
        assertTrue(sharedJpegUri.toString().startsWith(authorityPrefix))
        assertTrue(
          "Shared JPEG URI must stream valid JPEG bytes",
          DeviceTestSupport.isValidJpegHeader(DeviceTestSupport.readHeader(resolver, sharedJpegUri))
        )
        if (rawAttached) {
          val sharedDngUri = clipData.getItemAt(1).uri
          assertTrue(sharedDngUri.toString().startsWith(authorityPrefix))
          assertTrue(
            "Shared DNG URI must stream valid TIFF/DNG bytes",
            DeviceTestSupport.isValidTiffHeader(DeviceTestSupport.readHeader(resolver, sharedDngUri))
          )
        }
      } finally {
        Intents.release()
      }

      // Verify Save writes valid MediaStore entries under Pictures/FeralCamera
      composeRule.onNodeWithText(saveText).performClick()
      DeviceTestSupport.waitUntilTextExists(composeRule, savedBannerText, timeoutMs = 15_000L)
      composeRule.onNodeWithText(doneText).assertIsDisplayed()

      insertedRows = DeviceTestSupport.queryFeralCameraMedia(resolver, startSec)
      val jpegRow = insertedRows.firstOrNull { it.mimeType == PhotoStore.MIME_JPEG }
      assertNotNull("Expected saved JPEG in MediaStore under Pictures/FeralCamera", jpegRow)
      assertTrue(jpegRow!!.displayName.startsWith("FeralCamera_"))
      assertTrue(jpegRow.sizeBytes > 0L)
      assertTrue(
        "MediaStore JPEG must start with valid JPEG magic bytes",
        DeviceTestSupport.isValidJpegHeader(DeviceTestSupport.readHeader(resolver, jpegRow.uri))
      )

      if (rawAttached) {
        val dngRow = insertedRows.firstOrNull { it.mimeType == PhotoStore.MIME_DNG }
        assertNotNull("Expected saved DNG (image/x-adobe-dng) in MediaStore", dngRow)
        assertTrue(dngRow!!.sizeBytes > 0L)
        assertEquals(
          jpegRow.displayName.removeSuffix(".jpg"),
          dngRow.displayName.removeSuffix(".dng")
        )
        assertTrue(
          "MediaStore DNG must start with valid TIFF/DNG magic bytes",
          DeviceTestSupport.isValidTiffHeader(DeviceTestSupport.readHeader(resolver, dngRow.uri))
        )
      }

      // Done returns to CameraScreen and leaves cached JPEG (and DNG) intact for sharing
      composeRule.onNodeWithText(doneText).performClick()
      DeviceTestSupport.waitUntilTextExists(composeRule, settingsText, timeoutMs = 10_000L)
      assertTrue("Done after Share must retain cached JPEG", createdJpegs.single().exists())
      if (rawAttached) {
        val validRaw = createdRaws.firstOrNull { it.exists() && it.length() > 0L }
        assertNotNull("Done after Share must retain cached DNG", validRaw)
      }
    } finally {
      DeviceTestSupport.deleteMediaRows(resolver, insertedRows)
      createdJpegs.forEach { it.delete() }
      createdRaws.forEach { it.delete() }
    }
  }

  @Suppress("DEPRECATION")
  private fun Intent.extraIntent(key: String): Intent? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      getParcelableExtra(key, Intent::class.java)
    } else {
      getParcelableExtra(key)
    }
}
