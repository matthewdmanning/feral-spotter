/**
 * The camera mode strip's decisions, as pure functions.
 *
 * A mode is a field condition, or null for Standard (the regular capture
 * tuning, no field condition). Capture priority stays in Settings.
 */

import {
  NATIVE_FIELD_CONDITIONS,
  type NativeFieldCondition,
} from '@/modules/native-identification-camera/src/types'

/** A field condition, or null for Standard. */
export type CameraMode = NativeFieldCondition | null

/** Strip order: Standard first, then the field conditions as the native module lists them. */
export const CAMERA_MODE_ORDER: readonly CameraMode[] = [
  null,
  ...NATIVE_FIELD_CONDITIONS,
]

/**
 * The modes to offer. `reported` is what the native view last said it can run;
 * null means it has not said yet, so every mode is offered. That is not the
 * same as an empty list: `night` falls back to `low_light` on the device, so
 * offering it early is harmless, while hiding it for good is not.
 */
export function offeredModes(
  reported: readonly NativeFieldCondition[] | null,
): CameraMode[] {
  return CAMERA_MODE_ORDER.filter(
    (mode) => mode === null || reported === null || reported.includes(mode),
  )
}

/**
 * The mode the strip highlights. The stored choice wins while it can run. When
 * it cannot (a device without Night, say), show what the view actually ran so
 * the strip does not claim a mode the capture did not use. The stored choice is
 * left alone: it applies again where it can run.
 */
export function shownMode(
  stored: CameraMode,
  offered: readonly CameraMode[],
  ran: CameraMode,
): CameraMode {
  if (offered.includes(stored)) return stored
  return offered.includes(ran) ? ran : null
}

/** The neighbouring offered mode, or the same one at either end of the strip. */
export function neighbourMode(
  current: CameraMode,
  offered: readonly CameraMode[],
  step: 1 | -1,
): CameraMode {
  const index = offered.indexOf(current)
  if (index < 0) return current
  return offered[Math.min(offered.length - 1, Math.max(0, index + step))]
}
