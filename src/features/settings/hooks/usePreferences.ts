/**
 * features/settings/hooks/usePreferences.ts
 * The Preferences page's state and actions: theme, haptics, the Photos
 * toggles and capture priority. Each change is saved at once.
 */

import { useState } from 'react'
import { Platform } from 'react-native'
import {
  CAPTURE_PRIORITY_SETTINGS,
  capturePriorityOf,
  capturePriorityVisible,
  type CapturePriority,
} from '@/src/features/settings/config/capturePriority'
import { visiblePhotoToggles } from '@/src/features/settings/config/photoToggles'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import {
  getThemeMode,
  setThemeMode as saveThemeMode,
  type ThemeMode,
} from '@/src/shared/config/unistyles'
import {
  getHapticsEnabled,
  selectionHaptic,
  setHapticsEnabled,
} from '@/src/shared/lib/haptics'

const VISIBLE_TOGGLES = visiblePhotoToggles(FEATURE_FLAGS, Platform.OS)
/** Toggles every build shows. */
const PHOTO_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => !toggle.flag)
/** Toggles behind a developer feature flag. */
const DEVELOPER_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => toggle.flag)

type PhotoToggleKey = (typeof VISIBLE_TOGGLES)[number]['key']

export function usePreferences() {
  // Theme and haptics are kept in MMKV, not a store; state mirrors them.
  const [themeMode, setSelectedThemeMode] = useState<ThemeMode>(getThemeMode)
  const [hapticsOn, setHapticsOn] = useState(getHapticsEnabled)
  const settings = useSettingsStore((s) => s.settings)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const updateSettings = useSettingsStore((s) => s.updateSettings)

  const setThemeMode = (next: ThemeMode) => {
    saveThemeMode(next)
    setSelectedThemeMode(next)
  }

  const setHaptics = (next: boolean) => {
    setHapticsEnabled(next)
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
    developerToggles: DEVELOPER_TOGGLES,
    setToggle,
    // Read per render: the flag can change at runtime.
    showCapturePriority: capturePriorityVisible(FEATURE_FLAGS, Platform.OS),
    capturePriority: capturePriorityOf(settings),
    setCapturePriority,
  }
}
