/**
 * features/settings/hooks/usePreferences.ts
 * The Preferences page's state and actions: theme, haptics, the Photos
 * toggles, capture priority and the file a capture saves. Each change is
 * saved at once.
 */

import { Platform } from 'react-native'
import {
  CAPTURE_PRIORITY_SETTINGS,
  capturePriorityOf,
  capturePriorityVisible,
  type CapturePriority,
} from '@/src/features/settings/config/capturePriority'
import { visiblePhotoToggles } from '@/src/features/settings/config/photoToggles'
import {
  chosenFieldCondition,
  savedFileType,
} from '@/src/features/settings/config/savedFileType'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { cameraCopy } from '@/src/shared/config/text'
import { useCameraCapabilityStore } from '@/src/shared/hooks/useCameraCapabilityStore'
import { useDevicePreferencesStore } from '@/src/shared/hooks/useDevicePreferencesStore'
import { selectionHaptic } from '@/src/shared/lib/haptics'

const VISIBLE_TOGGLES = visiblePhotoToggles(FEATURE_FLAGS, Platform.OS)
/** Toggles every build shows. */
const PHOTO_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => !toggle.flag)
/** Toggles behind the experimental camera flag. */
const EXPERIMENTAL_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => toggle.flag)

type PhotoToggleKey = (typeof VISIBLE_TOGGLES)[number]['key']

export function usePreferences() {
  const themeMode = useDevicePreferencesStore((s) => s.themeMode)
  const setThemeMode = useDevicePreferencesStore((s) => s.setThemeMode)
  const hapticsOn = useDevicePreferencesStore((s) => s.hapticsOn)
  const setHapticsOn = useDevicePreferencesStore((s) => s.setHapticsOn)
  const settings = useSettingsStore((s) => s.settings)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const updateSettings = useSettingsStore((s) => s.updateSettings)
  const rawJpegSupported = useCameraCapabilityStore((s) => s.rawJpegSupported)

  const setHaptics = (next: boolean) => {
    setHapticsOn(next)
    // After the save, so turning haptics on confirms with one.
    selectionHaptic()
  }

  const setToggle = (key: PhotoToggleKey, value: boolean) =>
    updateSetting(key, value)

  const setCapturePriority = (next: CapturePriority) =>
    updateSettings(CAPTURE_PRIORITY_SETTINGS[next])

  return {
    themeMode,
    setThemeMode,
    hapticsOn,
    setHaptics,
    settings,
    photoToggles: PHOTO_TOGGLES,
    experimentalToggles: EXPERIMENTAL_TOGGLES,
    setToggle,
    // Read per render: the flag can change at runtime.
    showCapturePriority: capturePriorityVisible(FEATURE_FLAGS, Platform.OS),
    capturePriority: capturePriorityOf(settings),
    setCapturePriority,
    /**
     * The file the camera's chosen mode saves on this device. Field modes
     * run on Android only, so iOS always reads JPEG.
     */
    fileType:
      cameraCopy.fileTypes[
        savedFileType(
          Platform.OS === 'android'
            ? chosenFieldCondition(settings.camera_field_condition)
            : null,
          rawJpegSupported,
        )
      ],
  }
}
