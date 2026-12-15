package feralspotter.camera.core

import android.hardware.camera2.CameraMetadata
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalZeroShutterLag
import androidx.camera.core.ImageCapture
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The failure this guards: a config built with a value the device does not
 * advertise. An unsupported output format makes bindToLifecycle throw, and an
 * unadvertised Camera2 mode is undefined behaviour. So every condition is
 * resolved against every combination of advertised capabilities, from a bare
 * LEGACY-like camera to a FULL one, and each resolved value is checked against
 * what that device advertised.
 */
@OptIn(ExperimentalZeroShutterLag::class)
class FieldCaptureConfigTest {
  private val jpegOnly = setOf(ImageCapture.OUTPUT_FORMAT_JPEG)
  private val withRaw = setOf(
    ImageCapture.OUTPUT_FORMAT_JPEG,
    ImageCapture.OUTPUT_FORMAT_RAW,
    ImageCapture.OUTPUT_FORMAT_RAW_JPEG
  )

  // RAW without RAW+JPEG: CameraX drops RAW+JPEG on devices whose HAL cannot
  // stream both at full size.
  private val rawWithoutJpeg = setOf(ImageCapture.OUTPUT_FORMAT_JPEG, ImageCapture.OUTPUT_FORMAT_RAW)

  private val noiseModeSets = listOf<Set<Int>>(
    emptySet(),
    setOf(CameraMetadata.NOISE_REDUCTION_MODE_FAST),
    setOf(
      CameraMetadata.NOISE_REDUCTION_MODE_OFF,
      CameraMetadata.NOISE_REDUCTION_MODE_FAST,
      CameraMetadata.NOISE_REDUCTION_MODE_HIGH_QUALITY
    )
  )
  private val edgeModeSets = listOf<Set<Int>>(
    emptySet(),
    setOf(CameraMetadata.EDGE_MODE_FAST),
    setOf(CameraMetadata.EDGE_MODE_OFF, CameraMetadata.EDGE_MODE_FAST, CameraMetadata.EDGE_MODE_HIGH_QUALITY)
  )
  private val hotPixelModeSets = listOf<Set<Int>>(
    emptySet(),
    setOf(CameraMetadata.HOT_PIXEL_MODE_FAST),
    setOf(CameraMetadata.HOT_PIXEL_MODE_FAST, CameraMetadata.HOT_PIXEL_MODE_HIGH_QUALITY)
  )
  private val stabilizationSets = listOf<Set<Int>>(
    emptySet(),
    setOf(CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_OFF),
    setOf(
      CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_OFF,
      CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON
    )
  )

  private fun devices(): Sequence<FieldCaptureDevice> = sequence {
    for (zsl in listOf(false, true))
      for (formats in listOf(jpegOnly, rawWithoutJpeg, withRaw))
        for (noise in noiseModeSets)
          for (edge in edgeModeSets)
            for (hotPixel in hotPixelModeSets)
              for (stabilization in stabilizationSets)
                for (night in listOf(false, true))
                  yield(
                    FieldCaptureDevice(zsl, formats, noise, edge, hotPixel, stabilization, night)
                  )
  }

  private fun assertAdvertisedOrUnset(value: Int?, advertised: Set<Int>, what: String) {
    if (value != null) assertTrue("$what $value not in $advertised", value in advertised)
  }

  @Test
  fun everyResolvedValueIsOneTheDeviceAdvertises() {
    for (condition in FieldCondition.entries) {
      for (device in devices()) {
        val config = condition.resolve(device)
        val context = "${condition.telemetryName} on $device"

        assertTrue(context, config.outputFormat in device.outputFormats)
        // Upload takes the JPEG, so RAW is only ever written beside one.
        assertTrue(context, config.outputFormat != ImageCapture.OUTPUT_FORMAT_RAW)
        if (config.captureMode == ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG) {
          assertTrue(context, device.zslSupported)
          // CameraX's ZSL reprocess request owns the processing keys.
          assertNull(context, config.noiseReductionMode)
          assertNull(context, config.edgeMode)
          assertNull(context, config.hotPixelMode)
          // Never ZSL with RAW: Camera2 makes them exclusive per request.
          assertEquals(context, ImageCapture.OUTPUT_FORMAT_JPEG, config.outputFormat)
        }
        assertAdvertisedOrUnset(config.noiseReductionMode, device.noiseReductionModes, context)
        assertAdvertisedOrUnset(config.edgeMode, device.edgeModes, context)
        assertAdvertisedOrUnset(config.hotPixelMode, device.hotPixelModes, context)
        assertAdvertisedOrUnset(
          config.opticalStabilizationMode,
          device.opticalStabilizationModes,
          context
        )
        assertTrue(context, config.jpegQuality in 1..100)

        assertPreferenceHonoured(condition, device, config, context)
        assertSettingsNameEveryKeySet(config, context)
      }
    }
  }

  /**
   * The other half of the contract: a safe value is not enough, it must be the
   * condition's most-preferred value the device advertises. Without this a
   * resolver that ignores every preference, or stops asking for RAW, passes.
   */
  private fun assertPreferenceHonoured(
    condition: FieldCondition,
    device: FieldCaptureDevice,
    config: FieldCaptureConfig,
    context: String
  ) {
    // A fallback resolves as the condition that ran, not the one asked for.
    val spec = config.condition.spec
    val expectedMode = spec.captureModes.firstOrNull {
      it != ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG || device.zslSupported
    } ?: ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
    assertEquals(context, expectedMode, config.captureMode)
    assertEquals(
      context,
      spec.outputFormats.first { it in device.outputFormats || it == ImageCapture.OUTPUT_FORMAT_JPEG },
      config.outputFormat
    )
    assertEquals(context, spec.highResolutionPool, config.highResolutionPool)
    assertEquals(context, spec.jpegQuality, config.jpegQuality)

    // Under ZSL the processing keys are deliberately unset (checked above).
    if (config.captureMode != ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG) {
      assertEquals(context, firstIn(spec.noiseReductionModes, device.noiseReductionModes), config.noiseReductionMode)
      assertEquals(context, firstIn(spec.edgeModes, device.edgeModes), config.edgeMode)
      assertEquals(context, firstIn(spec.hotPixelModes, device.hotPixelModes), config.hotPixelMode)
    }
    val oisOn = CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON
    assertEquals(
      context,
      if (spec.opticalStabilization && oisOn in device.opticalStabilizationModes) oisOn else null,
      config.opticalStabilizationMode
    )
  }

  /**
   * The photo's metadata must name what ran: a key set on the still request
   * appears by name, and an unset key is absent rather than reported as a
   * value it never had.
   */
  private fun assertSettingsNameEveryKeySet(config: FieldCaptureConfig, context: String) {
    val settings = CaptureSettings.of(
      tuning = CaptureTuning.NEITHER,
      fieldConfig = config,
      captureMode = config.captureMode,
      jpegQuality = config.jpegQuality,
      frameRateRange = null
    )
    val keys = mapOf(
      "noise_reduction_mode" to config.noiseReductionMode,
      "edge_mode" to config.edgeMode,
      "hot_pixel_mode" to config.hotPixelMode,
      "optical_stabilization_mode" to config.opticalStabilizationMode
    )
    for ((key, value) in keys) {
      if (value == null) {
        assertNull("$context: $key", settings[key])
      } else {
        assertTrue("$context: $key=${settings[key]}", settings[key]?.startsWith("mode_") == false)
      }
    }
    assertEquals(context, config.condition.telemetryName, settings["field_condition"])
    assertEquals(context, FieldCaptureConfig.outputFormatName(config.outputFormat), settings["output_format"])
  }

  /**
   * The failure this guards: Night requests RAW+JPEG on a device that lists
   * RAW. Extensions refuse RAW, so the bind would fail. Night must stay JPEG
   * on every device, including one that advertises RAW.
   */
  @Test
  fun nightNeverRequestsRaw() {
    for (device in devices()) {
      val config = FieldCondition.NIGHT.resolve(device)
      if (config.condition == FieldCondition.NIGHT) {
        assertEquals(ImageCapture.OUTPUT_FORMAT_JPEG, config.outputFormat)
        assertTrue(!config.writesRaw)
      }
    }
  }

  /**
   * The failure this guards: Night resolves to the Night config on a device
   * without the extension, so the session binds an extension selector the
   * device cannot serve. It must run low_light and still say Night was asked.
   */
  @Test
  fun nightFallsBackToLowLightWhereExtensionIsMissing() {
    val device = devices().first { !it.nightExtensionAvailable && ImageCapture.OUTPUT_FORMAT_RAW_JPEG in it.outputFormats }
    val config = FieldCondition.NIGHT.resolve(device)

    assertEquals(FieldCondition.LOW_LIGHT, config.condition)
    assertEquals(FieldCondition.NIGHT, config.requestedCondition)
    assertTrue(config.fellBackFromNight)
    assertTrue(!config.usesNightExtension)
    assertEquals(FieldCondition.LOW_LIGHT.resolve(device).outputFormat, config.outputFormat)
    assertEquals("night", config.diagnosticFields()["field_requested_condition"])
    assertEquals("low_light", config.diagnosticFields()["field_condition"])
  }

  @Test
  fun nightRunsAsNightWhereExtensionIsAvailable() {
    val device = devices().first { it.nightExtensionAvailable }
    val config = FieldCondition.NIGHT.resolve(device)

    assertEquals(FieldCondition.NIGHT, config.condition)
    assertTrue(config.usesNightExtension)
    assertTrue(!config.fellBackFromNight)
    assertEquals("night", config.diagnosticFields()["field_condition"])
  }

  @Test
  fun otherConditionsIgnoreNightAvailability() {
    for (device in devices()) {
      for (condition in FieldCondition.entries - FieldCondition.NIGHT) {
        val config = condition.resolve(device)
        assertEquals(condition, config.condition)
        assertEquals(condition, config.requestedCondition)
        assertTrue(!config.usesNightExtension)
      }
    }
  }

  @Test
  fun settingsNameTheRequestedConditionOnlyAfterAFallback() {
    fun settings(config: FieldCaptureConfig) = CaptureSettings.of(
      tuning = CaptureTuning.NEITHER,
      fieldConfig = config,
      captureMode = config.captureMode,
      jpegQuality = config.jpegQuality,
      frameRateRange = null
    )
    val without = devices().first { !it.nightExtensionAvailable }
    val with = devices().first { it.nightExtensionAvailable }

    assertEquals("night", settings(FieldCondition.NIGHT.resolve(with))["field_condition"])
    assertNull(settings(FieldCondition.NIGHT.resolve(with))["field_requested_condition"])
    assertEquals("low_light", settings(FieldCondition.NIGHT.resolve(without))["field_condition"])
    assertEquals("night", settings(FieldCondition.NIGHT.resolve(without))["field_requested_condition"])
  }

  @Test
  fun availableConditionsHideNightOnlyWhereMissing() {
    assertEquals(
      listOf("low_light", "distant_motion", "fine_detail"),
      FieldCondition.availableTelemetryNames(nightExtensionAvailable = false)
    )
    assertEquals(
      listOf("low_light", "distant_motion", "fine_detail", "night"),
      FieldCondition.availableTelemetryNames(nightExtensionAvailable = true)
    )
    assertEquals(FieldCondition.NIGHT, FieldCondition.fromProp("night"))
  }

  private fun firstIn(preferred: List<Int>, advertised: Set<Int>): Int? =
    preferred.firstOrNull { it in advertised }
}
