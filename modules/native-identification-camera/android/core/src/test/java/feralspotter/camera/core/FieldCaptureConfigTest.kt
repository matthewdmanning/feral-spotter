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

  // A camera that reports no array size leaves nothing to filter RAW to.
  private val sensorArraySets = listOf<Set<Pair<Int, Int>>>(emptySet(), setOf(4080 to 3072))

  private fun devices(): Sequence<FieldCaptureDevice> = sequence {
    for (zsl in listOf(false, true))
      for (formats in listOf(jpegOnly, rawWithoutJpeg, withRaw))
        for (noise in noiseModeSets)
          for (edge in edgeModeSets)
            for (hotPixel in hotPixelModeSets)
              for (stabilization in stabilizationSets)
                for (arrays in sensorArraySets)
                  yield(FieldCaptureDevice(zsl, formats, noise, edge, hotPixel, stabilization, arrays))
  }

  // The Night extension is a flag on a device, not another dimension of the
  // matrix above: only the Night condition reads it, so only it is run both ways.
  private fun FieldCondition.devicesToTry(): Sequence<FieldCaptureDevice> =
    if (this == FieldCondition.NIGHT) {
      devices().flatMap { sequenceOf(it, it.copy(nightExtensionAvailable = true)) }
    } else {
      devices()
    }

  // RAW-capable under both rules: lists RAW+JPEG and has a sensor array size.
  private val withoutNight = devices().first {
    ImageCapture.OUTPUT_FORMAT_RAW_JPEG in it.outputFormats && it.sensorArraySizes.isNotEmpty()
  }
  private val withNight = withoutNight.copy(nightExtensionAvailable = true)

  private fun assertAdvertisedOrUnset(value: Int?, advertised: Set<Int>, what: String) {
    if (value != null) assertTrue("$what $value not in $advertised", value in advertised)
  }

  @Test
  fun everyResolvedValueIsOneTheDeviceAdvertises() {
    for (condition in FieldCondition.entries) {
      for (device in condition.devicesToTry()) {
        val config = condition.resolve(device)
        val context = "${condition.telemetryName} on $device"

        assertTrue(context, config.outputFormat in device.outputFormats)
        // Upload takes the JPEG, so RAW is only ever written beside one.
        assertTrue(context, config.outputFormat != ImageCapture.OUTPUT_FORMAT_RAW)
        // RAW is written only when the RAW stream can be held to a sensor
        // array size; any other size crashes DngCreator (#554).
        if (config.writesRaw) assertTrue(context, config.sensorArraySizes.isNotEmpty())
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
      spec.outputFormats.first {
        it == ImageCapture.OUTPUT_FORMAT_JPEG ||
          (it in device.outputFormats && device.sensorArraySizes.isNotEmpty())
      },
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
   * The RAW candidates CameraX offered on a Pixel 7 back camera. Without the
   * filter, a 60 FPS range made CameraX pick 2032x1536, which DngCreator
   * rejects. Only the array size may reach it.
   */
  @Test
  fun rawFilterKeepsOnlySensorArraySizes() {
    val candidates = listOf(4080 to 3072, 4080 to 2288, 2032 to 1536)

    assertEquals(
      listOf(4080 to 3072),
      keepSensorArraySizes(candidates, setOf(4080 to 3072)) { it }
    )
  }

  /**
   * The failure this guards: a camera reports an array size that its RAW
   * stream does not offer. The resolution filter would then keep no size and
   * the bind would fail. The device must resolve to JPEG instead.
   */
  @Test
  fun rawWithNoArraySizedStreamFallsBackToJpeg() {
    val arrays = rawSizesAtSensorArray(
      rawSizes = listOf(4080 to 2288, 2032 to 1536),
      arraySizes = setOf(4080 to 3072)
    )
    val device = FieldCaptureDevice(
      false, withRaw, emptySet(), emptySet(), emptySet(), emptySet(), arrays
    )

    assertTrue(arrays.isEmpty())
    assertEquals(ImageCapture.OUTPUT_FORMAT_JPEG, FieldCondition.LOW_LIGHT.resolve(device).outputFormat)
  }

  /**
   * The failure this guards: Night resolves to the Night config on a device
   * without the extension, so the session binds an extension selector the
   * device cannot serve. It must run low_light and still say Night was asked.
   * The device lists RAW+JPEG, so a Night config that kept RAW would show.
   */
  @Test
  fun nightFallsBackToLowLightWhereExtensionIsMissing() {
    val config = FieldCondition.NIGHT.resolve(withoutNight)

    assertEquals(FieldCondition.LOW_LIGHT, config.condition)
    assertEquals(FieldCondition.NIGHT, config.requestedCondition)
    assertTrue(config.fellBackFromNight)
    assertTrue(!config.usesNightExtension)
    assertEquals(FieldCondition.LOW_LIGHT.resolve(withoutNight).outputFormat, config.outputFormat)
    assertEquals("night", config.diagnosticFields()["field_requested_condition"])
    assertEquals("low_light", config.diagnosticFields()["field_condition"])
  }

  /**
   * The failure this guards: Night requests RAW+JPEG on a device that lists
   * it. Extensions refuse RAW, so the bind would fail. The device here
   * advertises RAW+JPEG and Night must still resolve to JPEG.
   */
  @Test
  fun nightRunsAsNightAndNeverRequestsRaw() {
    val config = FieldCondition.NIGHT.resolve(withNight)

    assertEquals(FieldCondition.NIGHT, config.condition)
    assertTrue(config.usesNightExtension)
    assertTrue(!config.fellBackFromNight)
    assertEquals(ImageCapture.OUTPUT_FORMAT_JPEG, config.outputFormat)
    assertTrue(!config.writesRaw)
    assertEquals("night", config.diagnosticFields()["field_condition"])
    assertNull(config.diagnosticFields()["field_requested_condition"])
  }

  @Test
  fun otherConditionsIgnoreNightAvailability() {
    for (condition in FieldCondition.entries - FieldCondition.NIGHT) {
      for (device in listOf(withoutNight, withNight)) {
        val config = condition.resolve(device)
        assertEquals(condition, config.condition)
        assertEquals(condition, config.requestedCondition)
        assertTrue(!config.usesNightExtension)
        assertNull(config.requestedConditionAfterFallback)
      }
    }
  }

  /** One key spelling and one rule (only after a fallback) in every report. */
  @Test
  fun everyReportNamesTheRequestedConditionOnlyAfterAFallback() {
    fun settings(config: FieldCaptureConfig) = CaptureSettings.of(
      tuning = CaptureTuning.NEITHER,
      fieldConfig = config,
      captureMode = config.captureMode,
      jpegQuality = config.jpegQuality,
      frameRateRange = null
    )
    val ran = FieldCondition.NIGHT.resolve(withNight)
    val fellBack = FieldCondition.NIGHT.resolve(withoutNight)

    assertEquals("night", settings(ran)["field_condition"])
    assertNull(settings(ran)["field_requested_condition"])
    assertNull(ran.requestedConditionAfterFallback)
    assertEquals("low_light", settings(fellBack)["field_condition"])
    assertEquals("night", settings(fellBack)["field_requested_condition"])
    assertEquals("night", fellBack.requestedConditionAfterFallback)
  }

  @Test
  fun availabilityRuleIsOneFunction() {
    assertTrue(!FieldCondition.NIGHT.isAvailable(nightExtensionAvailable = false))
    assertTrue(FieldCondition.NIGHT.isAvailable(nightExtensionAvailable = true))
    for (condition in FieldCondition.entries - FieldCondition.NIGHT) {
      assertTrue(condition.isAvailable(nightExtensionAvailable = false))
    }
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
