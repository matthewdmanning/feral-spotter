package feralspotter.camera.app

import feralspotter.camera.core.CameraSessionController
import feralspotter.camera.core.FieldCondition

enum class Lens(val position: String) {
  BACK("back"),
  FRONT("front");

  fun flipped(): Lens = if (this == BACK) FRONT else BACK
}

/** Flash for the next capture. [coreName] is what CameraSessionController.capture takes. */
enum class Flash(val coreName: String) {
  AUTO("auto"),
  ON("on"),
  OFF("off");

  /** Auto, then on, then off, then auto again: the React Native app's order. */
  fun next(): Flash = entries[(ordinal + 1) % entries.size]
}

/**
 * Everything the user can set before a capture. The defaults are the React
 * Native app's: back lens, flash auto, max detail and motion priority on.
 */
data class CameraSettings(
  val lens: Lens = Lens.BACK,
  val flash: Flash = Flash.AUTO,
  val fieldCondition: FieldCondition? = null,
  val maxDetail: Boolean = true,
  val motionPriority: Boolean = true,
  val subjectMetering: Boolean = false,
  val diagnostics: Boolean = false
) {
  /**
   * Copies these settings onto the controller as one batch. [active] is false
   * while no preview is on screen, which ends the session.
   */
  fun applyTo(controller: CameraSessionController, active: Boolean) {
    controller.position = lens.position
    controller.fieldCondition = fieldCondition
    controller.maxDetail = maxDetail
    controller.motionPriority = motionPriority
    controller.subjectMetering = subjectMetering
    controller.diagnostics = diagnostics
    controller.pinchZoom = true
    controller.isActive = active
    controller.applyPendingConfiguration()
  }
}
