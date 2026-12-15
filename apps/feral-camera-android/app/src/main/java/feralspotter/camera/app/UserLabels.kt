package feralspotter.camera.app

import androidx.annotation.StringRes
import feralspotter.camera.core.CaptureErrorCodes
import feralspotter.camera.core.FieldCondition

/**
 * What the user is told when the camera or a capture fails. The core's raw
 * text goes to logcat, never to the screen.
 */
enum class UserError(@get:StringRes val message: Int) {
  CAMERA_UNAVAILABLE(R.string.error_camera_unavailable),
  NOT_READY(R.string.error_not_ready),
  CAPTURE_FAILED(R.string.error_capture_failed);

  companion object {
    /** Maps a CaptureErrorCodes value. An unknown code is a failed capture. */
    fun fromCaptureCode(code: String): UserError = when (code) {
      CaptureErrorCodes.NOT_READY -> NOT_READY
      else -> CAPTURE_FAILED
    }
  }
}

/** The user-facing names for core values that are telemetry keys underneath. */
object UserLabels {
  @StringRes
  fun fieldCondition(condition: FieldCondition?): Int = when (condition) {
    null -> R.string.field_condition_none
    FieldCondition.LOW_LIGHT -> R.string.field_condition_low_light
    FieldCondition.DISTANT_MOTION -> R.string.field_condition_distant_motion
    FieldCondition.FINE_DETAIL -> R.string.field_condition_fine_detail
    FieldCondition.NIGHT -> R.string.field_condition_night
  }

  /** [captureModeName] is CaptureTuning.captureModeName's output. */
  @StringRes
  fun captureMode(captureModeName: String): Int = when (captureModeName) {
    "zero_shutter_lag" -> R.string.capture_mode_zero_shutter_lag
    "maximize_quality" -> R.string.capture_mode_maximize_quality
    else -> R.string.capture_mode_minimize_latency
  }

  @StringRes
  fun flash(flash: Flash): Int = when (flash) {
    Flash.OFF -> R.string.flash_off
    Flash.AUTO -> R.string.flash_auto
    Flash.ON -> R.string.flash_on
  }
}
