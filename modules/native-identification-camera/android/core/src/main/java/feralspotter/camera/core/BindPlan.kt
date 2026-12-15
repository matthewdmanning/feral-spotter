package feralspotter.camera.core

import androidx.camera.core.ImageCapture

/**
 * When the controller may bind. Pure, so a test can pin the decisions that
 * CameraX-backed code cannot reach on the JVM.
 *
 * Only a Night request waits for the CameraX Extensions manager: every other
 * session binds as soon as the camera provider is ready, so an extension
 * library that is slow or never answers cannot hold the preview.
 */
object BindGate {
  /** How long a Night request waits for the extensions manager before it settles as unavailable. */
  const val EXTENSIONS_WAIT_MS = 1_500L

  /** One check for every bind path: the host's apply call and the posted rebind. */
  fun shouldBindNow(
    providerReady: Boolean,
    extensionsSettled: Boolean,
    nightRequested: Boolean
  ): Boolean = providerReady && (extensionsSettled || !nightRequested)

  /**
   * Whether a manager that settles after a bind must tear it down and bind
   * again. Only Night changes what runs; other conditions just report the
   * updated availability.
   */
  fun rebindsWhenExtensionsSettle(nightRequested: Boolean): Boolean = nightRequested
}

/**
 * What one bind does, decided from the resolved field config. The controller
 * keeps the CameraX calls; this holds the choices.
 *
 * A Night session runs inside the device's extension pipeline, which owns the
 * frame rate, does not combine with low-light boost, does not honour a
 * Camera2 session callback, and loses its multi-frame fusion when flash fires.
 */
data class BindPlan(
  /** Bind through the extension-enabled selector; false binds the plain one. */
  val useExtensionSelector: Boolean,
  val allowFrameRateRange: Boolean,
  val allowLowLightBoost: Boolean,
  /** The profiling-only repeating-request callback. */
  val allowProfilingInterop: Boolean,
  /** Every capture runs with flash off, whatever the host asked for. */
  val forcesFlashOff: Boolean
) {
  /** The CameraX flash mode for a host's "on", "auto" or anything else (off). */
  fun flashMode(requested: String): Int = if (forcesFlashOff) {
    ImageCapture.FLASH_MODE_OFF
  } else {
    when (requested) {
      "on" -> ImageCapture.FLASH_MODE_ON
      "auto" -> ImageCapture.FLASH_MODE_AUTO
      else -> ImageCapture.FLASH_MODE_OFF
    }
  }

  /** A failed bind of an extension session is retried once as plain LOW_LIGHT. */
  val retriesAsLowLightAfterFailure: Boolean
    get() = useExtensionSelector

  companion object {
    fun of(fieldConfig: FieldCaptureConfig?): BindPlan {
      val night = fieldConfig?.usesNightExtension == true
      return BindPlan(
        useExtensionSelector = night,
        allowFrameRateRange = !night,
        allowLowLightBoost = !night,
        allowProfilingInterop = !night,
        forcesFlashOff = night
      )
    }

    fun flashModeName(flashMode: Int): String = when (flashMode) {
      ImageCapture.FLASH_MODE_ON -> "on"
      ImageCapture.FLASH_MODE_AUTO -> "auto"
      else -> "off"
    }
  }
}
