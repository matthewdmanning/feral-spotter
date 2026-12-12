/**
 * features/settings/config/photoToggles.ts
 * The Photos card's settings toggles, and which of them a build shows.
 */

import type { FeatureFlag } from '@/src/shared/config/constants'
import {
  shownInBuild,
  type BuildRule,
} from '@/src/features/settings/config/buildVisibility'
import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'

interface PhotoToggle extends BuildRule {
  key:
    | 'keep_photos_on_device'
    | 'ios_improved_camera_capture'
    | 'camera_subject_metering'
    | 'camera_performance_checks'
  label: string
}

export const PHOTO_TOGGLES: readonly PhotoToggle[] = [
  {
    key: 'keep_photos_on_device',
    label: settingsCopy.keepPhotosOnDevice,
    flag: null,
    platforms: null,
  },
  {
    key: 'ios_improved_camera_capture',
    label: settingsCopy.improvedIphoneCapture,
    flag: 'experimentalCamera',
    platforms: ['ios'],
  },
  {
    key: 'camera_subject_metering',
    label: settingsCopy.subjectMetering,
    flag: 'experimentalCamera',
    platforms: null,
  },
  {
    key: 'camera_performance_checks',
    label: settingsCopy.cameraPerformanceChecks,
    flag: 'experimentalCamera',
    platforms: null,
  },
]

/**
 * The toggles a build shows: those whose flag is on (or that have none) and
 * that suit the platform.
 */
export function visiblePhotoToggles(
  flags: Readonly<Record<FeatureFlag, boolean>>,
  os: string,
): PhotoToggle[] {
  return PHOTO_TOGGLES.filter((toggle) => shownInBuild(toggle, flags, os))
}
