/**
 * shared/hooks/useDevicePreferencesStore.ts
 * Theme and haptics, the device preferences kept in MMKV. Reads seed from
 * MMKV once; each set saves there and updates every subscriber at once.
 */

import { create } from 'zustand'
import {
  getThemeMode,
  setThemeMode as saveThemeMode,
  type ThemeMode,
} from '@/src/shared/config/unistyles'
import {
  getHapticsEnabled,
  setHapticsEnabled as saveHapticsEnabled,
} from '@/src/shared/lib/haptics'

interface DevicePreferencesState {
  themeMode: ThemeMode
  hapticsOn: boolean
  setThemeMode: (mode: ThemeMode) => void
  setHapticsOn: (on: boolean) => void
  /**
   * Back to the defaults after MMKV is cleared (Delete My Account): the
   * theme returns to system and the store re-reads haptics, so no page
   * keeps showing a choice the device no longer holds.
   */
  resetToDefaults: () => void
}

export const useDevicePreferencesStore = create<DevicePreferencesState>()(
  (set) => ({
    themeMode: getThemeMode(),
    hapticsOn: getHapticsEnabled(),
    setThemeMode: (themeMode) => {
      saveThemeMode(themeMode)
      set({ themeMode })
    },
    setHapticsOn: (hapticsOn) => {
      saveHapticsEnabled(hapticsOn)
      set({ hapticsOn })
    },
    resetToDefaults: () => {
      saveThemeMode('system')
      set({ themeMode: 'system', hapticsOn: getHapticsEnabled() })
    },
  }),
)
