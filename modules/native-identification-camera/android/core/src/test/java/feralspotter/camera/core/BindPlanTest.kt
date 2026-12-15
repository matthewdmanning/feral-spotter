package feralspotter.camera.core

import androidx.camera.core.ImageCapture
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The controller's bind decisions, which need CameraX to run for real. Each
 * test names the mutation of the controller it would catch.
 */
class BindPlanTest {
  private val device = FieldCaptureDevice(
    zslSupported = true,
    outputFormats = setOf(ImageCapture.OUTPUT_FORMAT_JPEG, ImageCapture.OUTPUT_FORMAT_RAW_JPEG),
    noiseReductionModes = emptySet(),
    edgeModes = emptySet(),
    hotPixelModes = emptySet(),
    opticalStabilizationModes = emptySet(),
    nightExtensionAvailable = true
  )

  private fun planFor(condition: FieldCondition?, nightAvailable: Boolean = true) =
    BindPlan.of(condition?.resolve(device.copy(nightExtensionAvailable = nightAvailable)))

  // Deleting the gate, or gating every condition on the extensions manager
  // (the first bind then waits on a library that may never answer).
  @Test
  fun onlyANightRequestWaitsForTheExtensionsManager() {
    assertFalse(BindGate.shouldBindNow(providerReady = true, extensionsSettled = false, nightRequested = true))
    assertTrue(BindGate.shouldBindNow(providerReady = true, extensionsSettled = true, nightRequested = true))
    assertTrue(BindGate.shouldBindNow(providerReady = true, extensionsSettled = false, nightRequested = false))
  }

  @Test
  fun neverBindsBeforeTheProvider() {
    for (settled in listOf(false, true)) {
      for (night in listOf(false, true)) {
        assertFalse(BindGate.shouldBindNow(providerReady = false, extensionsSettled = settled, nightRequested = night))
      }
    }
  }

  // A late manager rebinding a plain session (the visible restart), or not
  // rebinding a Night request that was waiting for it.
  @Test
  fun aLateManagerRebindsOnlyANightRequest() {
    assertTrue(BindGate.rebindsWhenExtensionsSettle(nightRequested = true))
    assertFalse(BindGate.rebindsWhenExtensionsSettle(nightRequested = false))
  }

  // Binding the plain selector for Night, or running the plain-session extras
  // (frame-rate range, low-light boost, profiling callback) under it.
  @Test
  fun nightBindsThroughTheExtensionAndSkipsThePlainSessionExtras() {
    val plan = planFor(FieldCondition.NIGHT)

    assertTrue(plan.useExtensionSelector)
    assertFalse(plan.allowFrameRateRange)
    assertFalse(plan.allowLowLightBoost)
    assertFalse(plan.allowProfilingInterop)
    assertTrue(plan.forcesFlashOff)
  }

  @Test
  fun everyOtherSessionBindsPlain() {
    val plain = BindPlan(
      useExtensionSelector = false,
      allowFrameRateRange = true,
      allowLowLightBoost = true,
      allowProfilingInterop = true,
      forcesFlashOff = false
    )
    assertEquals(plain, BindPlan.of(null))
    for (condition in FieldCondition.entries - FieldCondition.NIGHT) {
      assertEquals(plain, planFor(condition))
    }
  }

  // Night with no extension resolves as LOW_LIGHT: binding the extension
  // selector then would fail on a device that cannot serve it.
  @Test
  fun nightWithoutTheExtensionBindsPlain() {
    val plan = planFor(FieldCondition.NIGHT, nightAvailable = false)

    assertFalse(plan.useExtensionSelector)
    assertTrue(plan.allowFrameRateRange)
    assertFalse(plan.forcesFlashOff)
  }

  // A failed Night bind must retry as LOW_LIGHT, not leave a dead camera; a
  // plain bind that fails has nothing to fall back to.
  @Test
  fun onlyAFailedNightBindRetriesAsLowLight() {
    assertTrue(planFor(FieldCondition.NIGHT).retriesAsLowLightAfterFailure)
    assertFalse(planFor(FieldCondition.LOW_LIGHT).retriesAsLowLightAfterFailure)
    assertFalse(BindPlan.of(null).retriesAsLowLightAfterFailure)

    val retried = FieldCondition.NIGHT.resolve(device.copy(nightExtensionAvailable = false))
    assertEquals(FieldCondition.LOW_LIGHT, retried.condition)
    assertEquals("night", retried.requestedConditionAfterFallback)
    assertFalse(BindPlan.of(retried).retriesAsLowLightAfterFailure)
  }

  // Flash firing during a Night capture defeats its frame fusion.
  @Test
  fun nightCapturesRunWithFlashOffWhateverTheHostAsked() {
    val night = planFor(FieldCondition.NIGHT)
    val plain = planFor(FieldCondition.LOW_LIGHT)

    for (requested in listOf("on", "auto", "off")) {
      assertEquals(ImageCapture.FLASH_MODE_OFF, night.flashMode(requested))
    }
    assertEquals(ImageCapture.FLASH_MODE_ON, plain.flashMode("on"))
    assertEquals(ImageCapture.FLASH_MODE_AUTO, plain.flashMode("auto"))
    assertEquals(ImageCapture.FLASH_MODE_OFF, plain.flashMode("anything else"))
  }

  @Test
  fun flashModeNamesReportTheModeThatRan() {
    assertEquals("on", BindPlan.flashModeName(ImageCapture.FLASH_MODE_ON))
    assertEquals("auto", BindPlan.flashModeName(ImageCapture.FLASH_MODE_AUTO))
    assertEquals("off", BindPlan.flashModeName(ImageCapture.FLASH_MODE_OFF))
  }
}
