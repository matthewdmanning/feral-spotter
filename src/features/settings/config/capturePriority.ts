/**
 * The three native-camera capture priorities and their persisted boolean
 * representation.
 */

import type { FeatureFlag } from '@/src/shared/config/constants'

export type CapturePriority = 'speed' | 'balanced' | 'quality'

export interface CapturePrioritySettings {
  camera_max_detail: boolean
  camera_motion_priority: boolean
}

export const CAPTURE_PRIORITY_SETTINGS: Readonly<
  Record<CapturePriority, CapturePrioritySettings>
> = {
  speed: { camera_max_detail: false, camera_motion_priority: true },
  balanced: { camera_max_detail: true, camera_motion_priority: true },
  quality: { camera_max_detail: true, camera_motion_priority: false },
}

/**
 * The priority a stored pair names. Max detail off is Speed whatever the
 * motion flag says; with max detail on, motion priority picks Balanced.
 */
export function capturePriorityOf(
  settings: CapturePrioritySettings,
): CapturePriority {
  if (!settings.camera_max_detail) return 'speed'
  return settings.camera_motion_priority ? 'balanced' : 'quality'
}

/** The native camera runs on these platforms only. */
const CAPTURE_PRIORITY_PLATFORMS: readonly string[] = ['android', 'ios']

/** Capture priority tunes the native camera, so it shows only with it. */
export function capturePriorityVisible(
  flags: Readonly<Record<FeatureFlag, boolean>>,
  os: string,
): boolean {
  return flags.experimentalCamera && CAPTURE_PRIORITY_PLATFORMS.includes(os)
}
