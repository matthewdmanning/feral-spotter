package feralspotter.camera.core

import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.cameraCharacteristics
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalZeroShutterLag
import androidx.camera.core.ImageCapture
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat

/**
 * What the selected camera advertises for a field capture config, read
 * before binding so the use case is built with values the device accepts.
 */
@OptIn(ExperimentalZeroShutterLag::class)
internal fun readFieldCaptureDevice(
  cameraInfo: CameraInfo,
  nightExtensionAvailable: Boolean
): FieldCaptureDevice {
  val characteristics = cameraInfo.cameraCharacteristics
  fun modes(key: CameraCharacteristics.Key<IntArray>): Set<Int> =
    characteristics.get(key)?.toSet().orEmpty()
  return FieldCaptureDevice(
    zslSupported = cameraInfo.isZslSupported,
    outputFormats = ImageCapture.getImageCaptureCapabilities(cameraInfo).supportedOutputFormats,
    noiseReductionModes = modes(
      CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES
    ),
    edgeModes = modes(CameraCharacteristics.EDGE_AVAILABLE_EDGE_MODES),
    hotPixelModes = modes(CameraCharacteristics.HOT_PIXEL_AVAILABLE_HOT_PIXEL_MODES),
    opticalStabilizationModes = modes(
      CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION
    ),
    // Only array sizes the RAW stream offers: a resolution filter that
    // keeps no size fails the bind instead of falling back to JPEG.
    sensorArraySizes = rawSizesAtSensorArray(
      rawSizes = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        ?.let { map ->
          // Both return Array<out Size>?, which `+` cannot join: flatten as lists.
          listOfNotNull(
            map.getOutputSizes(ImageFormat.RAW_SENSOR),
            map.getHighResolutionOutputSizes(ImageFormat.RAW_SENSOR),
          ).flatMap { it.asList() }
        }
        .orEmpty()
        .map { it.width to it.height },
      arraySizes = setOfNotNull(
        characteristics.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
          ?.let { it.width to it.height },
        characteristics.get(CameraCharacteristics.SENSOR_INFO_PRE_CORRECTION_ACTIVE_ARRAY_SIZE)
          ?.let { it.width() to it.height() }
      )
    ),
    nightExtensionAvailable = nightExtensionAvailable
  )
}

/**
 * Whether the back camera saves RAW+JPEG in the RAW conditions (Low light,
 * Fine detail): the same rule [FieldCondition.resolve] applies at bind time,
 * read without binding a session or holding the camera. Run once at app
 * start so Settings can name the file type before the camera first opens.
 */
object RawJpegSupport {
  /** Calls [onResult] on the main thread: true, false, or null when unreadable. */
  fun check(context: Context, onResult: (Boolean?) -> Unit) {
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      // getCameraInfo throws when the device has no back camera: null then.
      val supported = try {
        val cameraInfo = future.get().getCameraInfo(CameraSelector.DEFAULT_BACK_CAMERA)
        FieldCondition.LOW_LIGHT.resolve(readFieldCaptureDevice(cameraInfo, false)).writesRaw
      } catch (error: Throwable) {
        null
      }
      onResult(supported)
    }, ContextCompat.getMainExecutor(context))
  }
}
