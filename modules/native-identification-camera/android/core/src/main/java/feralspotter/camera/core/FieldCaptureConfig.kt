package feralspotter.camera.core

import android.hardware.camera2.CameraMetadata
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalZeroShutterLag
import androidx.camera.core.ImageCapture

/**
 * Candidate still-capture configurations, one per field condition. Each one is
 * a set of preferences; [FieldCondition.resolve] turns it into what this
 * device can actually run.
 *
 * Scope: these configure the ImageCapture use case only — its builder options
 * and Camera2 still-request keys set through the CameraX 1.7 interop API
 * (`ImageCapture.Builder.camera2Interop`). A still-request key overrides the
 * same key for the still alone (Camera2Interop reference), so no preview key
 * changes here.
 *
 * What the still inherits from the session (checked 2026-11-16):
 * - The session's frame-rate range. CameraX writes it into the session
 *   parameters as CONTROL_AE_TARGET_FPS_RANGE, and builds the still request
 *   from those merged parameters (1.7.0-rc02
 *   UseCaseCameraRequestControlImpl.issueSingleCaptureAsync). Auto-exposure
 *   keeps each frame inside that range, so the still's exposure time cannot
 *   pass 1 / the range's lower bound. With motion priority on, the session
 *   takes the range with the highest lower bound: a 30–30 range caps the
 *   still near 1/30 s. These configs do not change the range.
 * - The auto-exposure state the preview frames converged on.
 *
 * Low-light boost is not part of a still capture: CameraX documents it for
 * the preview, video and image-analysis streams, keeps it on the preview
 * during an ImageCapture capture, and turns it off above 30 FPS
 * (CameraControl.enableLowLightBoostAsync reference).
 *
 * Status: CANDIDATES. The values come from the reference docs
 * (docs/references/2026-11-14-android-camera-capture-parameters.md and
 * 2026-11-15-document-camera-behavior.md), not from field captures. Each one
 * needs a device comparison before it becomes a default; the resolved values
 * are reported in diagnostics so a run can name what actually ran.
 */
enum class FieldCondition(
  /** Reported in telemetry and accepted as the `fieldCondition` prop. */
  val telemetryName: String,
  /** Internal so the resolver's test can check preferences, not just safety. */
  internal val spec: FieldCaptureSpec
) {
  /**
   * Dim light: dusk, night, shade under cars and porches.
   *
   * This config changes how the still is processed, not how long it is
   * exposed. Exposure comes from auto-exposure inside the session's
   * frame-rate range (class note above), so with motion priority on it buys
   * no extra light. Motion priority off leaves CameraX's default range,
   * which may allow longer exposures; that is a preview change too.
   *
   * - MAXIMIZE_QUALITY: CameraX documents only that images "may take longer
   *   to capture". Whether the device adds multi-frame processing is not
   *   documented.
   * - Normal-size pool, not the high-resolution one: the high-resolution pool
   *   may add capture latency. This choice makes no binning or noise claim;
   *   the low-light benefit is unmeasured.
   * - RAW+JPEG: the DNG keeps sensor data from before the JPEG pipeline's
   *   noise reduction, tone mapping and compression.
   * - Noise reduction HIGH_QUALITY, edge FAST: sharpening amplifies noise, so
   *   edge enhancement stays at the no-cost level.
   * - Hot-pixel correction HIGH_QUALITY: with exposure capped, auto-exposure
   *   raises sensor gain in dim light, and high gain makes hot pixels show.
   */
  LOW_LIGHT(
    telemetryName = "low_light",
    spec = FieldCaptureSpec(
      captureModes = listOf(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY),
      highResolutionPool = false,
      outputFormats = RAW_THEN_JPEG,
      jpegQuality = 95,
      noiseReductionModes = listOf(
        CameraMetadata.NOISE_REDUCTION_MODE_HIGH_QUALITY,
        CameraMetadata.NOISE_REDUCTION_MODE_FAST
      ),
      edgeModes = listOf(CameraMetadata.EDGE_MODE_FAST),
      hotPixelModes = listOf(
        CameraMetadata.HOT_PIXEL_MODE_HIGH_QUALITY,
        CameraMetadata.HOT_PIXEL_MODE_FAST
      ),
      opticalStabilization = true
    )
  ),

  /**
   * A cat across a lot or street that may bolt.
   *
   * - ZERO_SHUTTER_LAG: returns the buffered frame closest to the press, so
   *   the cat is where the user saw it. Falls back to MINIMIZE_LATENCY where
   *   ZSL is unsupported, and CameraX falls back itself when flash is on.
   * - JPEG only: CameraX does not document ZSL together with RAW, Camera2
   *   makes ZSL reprocessing and DNG capture exclusive per request, and a
   *   full-sensor DNG write lengthens shot-to-shot time.
   * - Normal-size pool: the high-resolution pool "might result in slower
   *   capture times". The default strategy already picks the largest normal
   *   size, and pinch zoom is a view zoom, so the photo stays full field for
   *   a later crop.
   * - Noise reduction and edge FAST: no capture-rate loss. Keys are not set at
   *   all when ZSL runs, so CameraX's ZSL reprocess request owns them.
   */
  DISTANT_MOTION(
    telemetryName = "distant_motion",
    spec = FieldCaptureSpec(
      captureModes = listOf(
        ZERO_SHUTTER_LAG_MODE,
        ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
      ),
      highResolutionPool = false,
      outputFormats = listOf(ImageCapture.OUTPUT_FORMAT_JPEG),
      jpegQuality = 95,
      noiseReductionModes = listOf(CameraMetadata.NOISE_REDUCTION_MODE_FAST),
      edgeModes = listOf(CameraMetadata.EDGE_MODE_FAST),
      hotPixelModes = listOf(CameraMetadata.HOT_PIXEL_MODE_FAST),
      opticalStabilization = true
    )
  ),

  /**
   * A close, still subject where markings decide identification: ear tips,
   * coat pattern, eye colour.
   *
   * - MAXIMIZE_QUALITY with the high-resolution pool: asks CameraX to prefer
   *   higher output dimensions at the cost of capture latency. The selected
   *   dimensions are recorded per capture; identification benefit is
   *   unmeasured and this is not a feature-quality guarantee.
   * - RAW+JPEG: the DNG preserves the sensor output alongside the JPEG; the
   *   downstream benefit is unmeasured.
   * - JPEG quality 100, noise reduction and edge HIGH_QUALITY: these settings
   *   may trade latency for processing quality; they are not a guarantee of
   *   feature quality.
   */
  FINE_DETAIL(
    telemetryName = "fine_detail",
    spec = FieldCaptureSpec(
      captureModes = listOf(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY),
      highResolutionPool = true,
      outputFormats = RAW_THEN_JPEG,
      jpegQuality = 100,
      noiseReductionModes = listOf(
        CameraMetadata.NOISE_REDUCTION_MODE_HIGH_QUALITY,
        CameraMetadata.NOISE_REDUCTION_MODE_FAST
      ),
      edgeModes = listOf(
        CameraMetadata.EDGE_MODE_HIGH_QUALITY,
        CameraMetadata.EDGE_MODE_FAST
      ),
      hotPixelModes = listOf(
        CameraMetadata.HOT_PIXEL_MODE_HIGH_QUALITY,
        CameraMetadata.HOT_PIXEL_MODE_FAST
      ),
      opticalStabilization = true
    )
  ),

  /**
   * The device's own Night shot: CameraX Extensions `ExtensionMode.NIGHT`.
   * It fuses several frames inside the device's extension pipeline, so it can
   * gather light that LOW_LIGHT cannot (LOW_LIGHT only changes processing).
   * A capture may take several seconds and the phone must be held still.
   *
   * - Bound through `ExtensionsManager.getExtensionEnabledCameraSelector`, and
   *   only when `isExtensionAvailable(selector, NIGHT)` is true
   *   ([FieldCaptureDevice.nightExtensionAvailable]). Otherwise [resolve]
   *   returns the LOW_LIGHT config and records NIGHT as the requested
   *   condition, so a run can tell which one ran.
   * - JPEG only: extensions refuse RAW, so no RAW format is ever listed.
   * - No Camera2 keys: the extension pipeline owns processing, and a key set
   *   on the still is not guaranteed to reach it.
   */
  NIGHT(
    telemetryName = "night",
    spec = FieldCaptureSpec(
      captureModes = listOf(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY),
      highResolutionPool = false,
      outputFormats = listOf(ImageCapture.OUTPUT_FORMAT_JPEG),
      jpegQuality = 95,
      noiseReductionModes = emptyList(),
      edgeModes = emptyList(),
      hotPixelModes = emptyList(),
      opticalStabilization = false
    )
  );

  /**
   * Picks the first preference the device advertises, for every setting.
   * NIGHT on a device without the Night extension resolves as LOW_LIGHT, with
   * [FieldCaptureConfig.requestedCondition] still NIGHT.
   */
  fun resolve(device: FieldCaptureDevice): FieldCaptureConfig {
    if (!isAvailable(device.nightExtensionAvailable)) {
      return LOW_LIGHT.resolve(device).copy(requestedCondition = this)
    }
    val captureMode = spec.captureModes.firstOrNull { mode ->
      mode != ZERO_SHUTTER_LAG_MODE || device.zslSupported
    } ?: ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
    // RAW needs a sensor array size to filter the RAW stream to (keepSensorArraySizes).
    val outputFormat = spec.outputFormats.firstOrNull { format ->
      format in device.outputFormats &&
        (format != ImageCapture.OUTPUT_FORMAT_RAW_JPEG || device.sensorArraySizes.isNotEmpty())
    } ?: ImageCapture.OUTPUT_FORMAT_JPEG
    // CameraX's ZSL path reprocesses a buffered frame with its own request.
    // Overriding processing keys on it is untested, so they are left alone.
    val ownsProcessingKeys = captureMode != ZERO_SHUTTER_LAG_MODE
    return FieldCaptureConfig(
      condition = this,
      requestedCondition = this,
      captureMode = captureMode,
      highResolutionPool = spec.highResolutionPool,
      outputFormat = outputFormat,
      jpegQuality = spec.jpegQuality,
      noiseReductionMode = if (ownsProcessingKeys) {
        firstAdvertised(spec.noiseReductionModes, device.noiseReductionModes)
      } else {
        null
      },
      edgeMode = if (ownsProcessingKeys) {
        firstAdvertised(spec.edgeModes, device.edgeModes)
      } else {
        null
      },
      hotPixelMode = if (ownsProcessingKeys) {
        firstAdvertised(spec.hotPixelModes, device.hotPixelModes)
      } else {
        null
      },
      opticalStabilizationMode = if (
        spec.opticalStabilization &&
        CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON in device.opticalStabilizationModes
      ) {
        CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON
      } else {
        null
      },
      sensorArraySizes = device.sensorArraySizes
    )
  }

  /**
   * The one availability rule: every condition runs on every camera, except
   * Night, which needs the camera's Night extension. [resolve] and
   * [availableTelemetryNames] both use it.
   */
  fun isAvailable(nightExtensionAvailable: Boolean): Boolean =
    this != NIGHT || nightExtensionAvailable

  companion object {
    /** null for an absent or unknown prop value: the capture tuning applies. */
    fun fromProp(value: String?): FieldCondition? =
      entries.firstOrNull { it.telemetryName == value }

    /** The conditions a camera can run, in declaration order. */
    fun availableTelemetryNames(nightExtensionAvailable: Boolean): List<String> =
      entries.filter { it.isAvailable(nightExtensionAvailable) }.map { it.telemetryName }
  }
}

/** One condition's preferences, each list in order of preference. */
data class FieldCaptureSpec(
  val captureModes: List<Int>,
  val highResolutionPool: Boolean,
  val outputFormats: List<Int>,
  val jpegQuality: Int,
  val noiseReductionModes: List<Int>,
  val edgeModes: List<Int>,
  val hotPixelModes: List<Int>,
  val opticalStabilization: Boolean
)

/**
 * What the selected camera advertises, read before the use case is built. An
 * empty mode set means the Camera2 key is absent on this device, so the key is
 * not set and the device default stands.
 */
data class FieldCaptureDevice(
  val zslSupported: Boolean,
  /** `ImageCaptureCapabilities.getSupportedOutputFormats()`. */
  val outputFormats: Set<Int>,
  val noiseReductionModes: Set<Int>,
  val edgeModes: Set<Int>,
  val hotPixelModes: Set<Int>,
  val opticalStabilizationModes: Set<Int>,
  /**
   * The RAW_SENSOR output sizes equal to `SENSOR_INFO_PIXEL_ARRAY_SIZE` or to
   * the size of `SENSOR_INFO_PRE_CORRECTION_ACTIVE_ARRAY_SIZE`, as width to
   * height ([rawSizesAtSensorArray]). DngCreator accepts a RAW_SENSOR buffer
   * of one of these sizes only. Empty means RAW falls back to JPEG.
   */
  val sensorArraySizes: Set<Pair<Int, Int>> = emptySet(),
  /** `ExtensionsManager.isExtensionAvailable(selector, ExtensionMode.NIGHT)`; false when unknown. */
  val nightExtensionAvailable: Boolean = false
)

/**
 * The RAW sizes DngCreator can write: those equal to a sensor array size.
 * CameraX otherwise picks a smaller RAW size when the full array cannot meet
 * the session's frame-rate range, and DngCreator then throws an
 * AssertionError that CameraX does not catch (#554).
 */
/**
 * The RAW stream's sizes that equal a sensor array size. Empty when none
 * does, so [FieldCondition.resolve] picks JPEG and the bind cannot fail on an
 * empty resolution filter.
 */
fun rawSizesAtSensorArray(
  rawSizes: List<Pair<Int, Int>>,
  arraySizes: Set<Pair<Int, Int>>
): Set<Pair<Int, Int>> = keepSensorArraySizes(rawSizes, arraySizes) { it }.toSet()

internal fun <S> keepSensorArraySizes(
  sizes: List<S>,
  sensorArraySizes: Set<Pair<Int, Int>>,
  dimensions: (S) -> Pair<Int, Int>
): List<S> = sizes.filter { dimensions(it) in sensorArraySizes }

/**
 * A condition resolved against one device: every value here is one the device
 * advertised. A null Camera2 mode means the key is not set.
 */
data class FieldCaptureConfig(
  /** The condition that ran. Differs from [requestedCondition] after a fallback. */
  val condition: FieldCondition,
  /** The condition the host asked for. */
  val requestedCondition: FieldCondition,
  val captureMode: Int,
  val highResolutionPool: Boolean,
  val outputFormat: Int,
  val jpegQuality: Int,
  val noiseReductionMode: Int?,
  val edgeMode: Int?,
  val hotPixelMode: Int?,
  val opticalStabilizationMode: Int?,
  /** From [FieldCaptureDevice.sensorArraySizes]; the RAW stream is filtered to these. */
  val sensorArraySizes: Set<Pair<Int, Int>> = emptySet()
) {
  /** RAW+JPEG writes a DNG beside the JPEG, so a capture takes two files. */
  val writesRaw: Boolean
    get() = outputFormat == ImageCapture.OUTPUT_FORMAT_RAW_JPEG

  /** True when the session must bind through the Night extension selector. */
  val usesNightExtension: Boolean
    get() = condition == FieldCondition.NIGHT

  /** Night was asked for but this device cannot run it, so LOW_LIGHT ran. */
  val fellBackFromNight: Boolean
    get() = requestedCondition == FieldCondition.NIGHT && condition != FieldCondition.NIGHT

  /**
   * The requested condition's name, only after a fallback; null otherwise. The
   * one source for the `field_requested_condition` key in session_bound, the
   * photo's settings and the ready event's `requestedFieldCondition`.
   */
  val requestedConditionAfterFallback: String?
    get() = if (fellBackFromNight) requestedCondition.telemetryName else null

  /** Every resolved value, by name, for the session_bound diagnostic. */
  fun diagnosticFields(): Map<String, Any> = buildMap {
    put("field_condition", condition.telemetryName)
    requestedConditionAfterFallback?.let { put("field_requested_condition", it) }
    put("field_capture_mode", CaptureTuning.captureModeName(captureMode))
    put("field_high_resolution_pool", highResolutionPool)
    put("field_output_format", outputFormatName(outputFormat))
    put("field_jpeg_quality", jpegQuality)
    put("field_noise_reduction_mode", noiseReductionMode ?: -1)
    put("field_edge_mode", edgeMode ?: -1)
    put("field_hot_pixel_mode", hotPixelMode ?: -1)
    put("field_optical_stabilization_mode", opticalStabilizationMode ?: -1)
  }

  companion object {
    fun outputFormatName(format: Int): String = when (format) {
      ImageCapture.OUTPUT_FORMAT_RAW_JPEG -> "raw_jpeg"
      ImageCapture.OUTPUT_FORMAT_RAW -> "raw"
      ImageCapture.OUTPUT_FORMAT_JPEG_ULTRA_HDR -> "jpeg_ultra_hdr"
      else -> "jpeg"
    }
  }
}

/** RAW is only ever requested with a JPEG beside it: upload takes the JPEG. */
private val RAW_THEN_JPEG = listOf(
  ImageCapture.OUTPUT_FORMAT_RAW_JPEG,
  ImageCapture.OUTPUT_FORMAT_JPEG
)

@OptIn(ExperimentalZeroShutterLag::class)
private const val ZERO_SHUTTER_LAG_MODE = ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG

private fun firstAdvertised(preferred: List<Int>, advertised: Set<Int>): Int? =
  preferred.firstOrNull { it in advertised }
