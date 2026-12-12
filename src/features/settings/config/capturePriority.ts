/**
 * The three native-camera capture priorities and their persisted boolean
 * representation.
 */

import type { FeatureFlag } from '@/src/shared/config/constants'
import {
  shownInBuild,
  type BuildRule,
} from '@/src/features/settings/config/buildVisibility'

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

/** Capture priority tunes the native camera, which runs on these platforms. */
const CAPTURE_PRIORITY_RULE: BuildRule = {
  flag: 'experimentalCamera',
  platforms: ['android', 'ios'],
}

export function capturePriorityVisible(
  flags: Readonly<Record<FeatureFlag, boolean>>,
  os: string,
): boolean {
  return shownInBuild(CAPTURE_PRIORITY_RULE, flags, os)
}
