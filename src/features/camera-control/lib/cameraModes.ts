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
 * null means it has not said yet. Until then every mode is offered except
 * `night`, the one that may turn out missing: showing it and then dropping it
 * would move chips under the thumb. It is offered early only when `keepNight`
 * says it is the chosen mode, and a report that lists it adds it later (the
 * extensions manager can answer late). That is not the same as an empty list,
 * which offers Standard alone.
 */
export function offeredModes(
  reported: readonly NativeFieldCondition[] | null,
  keepNight = false,
): CameraMode[] {
  return CAMERA_MODE_ORDER.filter((mode) => {
    if (mode === null) return true
    if (reported === null) return mode !== 'night' || keepNight
    return reported.includes(mode)
  })
}

/** Whether two reports list the same conditions in the same order. */
export function sameReport(
  a: readonly NativeFieldCondition[] | null,
  b: readonly NativeFieldCondition[] | null,
): boolean {
  if (a === b) return true
  return (
    a !== null &&
    b !== null &&
    a.length === b.length &&
    a.every((condition, index) => condition === b[index])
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

/** How far a one-finger drag must go, in dp, to count as a mode swipe. */
export const MODE_SWIPE_DISTANCE = 64

/**
 * The step a finished horizontal drag asks for: +1 (next mode) for a drag left,
 * -1 for a drag right, null when it was too short to count. Swiping left moves
 * along the strip, as on the Pixel camera.
 */
export function swipeStep(translationX: number): 1 | -1 | null {
  if (Math.abs(translationX) < MODE_SWIPE_DISTANCE) return null
  return translationX < 0 ? 1 : -1
}
