/**
 * features/permissions/hooks/locationAccessPrompt.ts
 * Contextual re-priming for Location access at point of use (#41, #611).
 * Two kinds of loss, one prompt each: the app's permission (ask the OS again
 * while it allows one, else offer Settings) and device-wide Location (only the
 * system setting can turn it on). A denial never blocks: the Map picker stays.
 */
import { captureHandledError } from '@/src/shared/analytics/analytics'
import { locationPermission } from '@/src/features/permissions/lib/locationPermission'
import {
  commonCopy,
  navigationCopy,
  permissionCopy,
} from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import * as Location from 'expo-location'
import { AppState, Linking, Platform } from 'react-native'

const ANDROID_LOCATION_SETTINGS = 'android.settings.LOCATION_SOURCE_SETTINGS'

/** iOS has no link to the system Location switch; the app's page is closest. */
function openDeviceLocationSettings() {
  if (Platform.OS !== 'android') return Linking.openSettings()
  return Linking.sendIntent(ANDROID_LOCATION_SETTINGS).catch(() => {
    captureHandledError('[location] open device settings')
    return Linking.openSettings()
  })
}

/** Runs once, the next time the app is back in front. Returns a cancel fn. */
function onNextReturn(callback: () => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return
    subscription.remove()
    callback()
  })
  return () => subscription.remove()
}

function offerSettings(
  title: string,
  message: string,
  open: () => Promise<void>,
  onReturn: () => void,
) {
  showAlert(title, message, [
    { text: commonCopy.notNow, style: 'cancel' },
    {
      text: navigationCopy.openSystemSettings,
      onPress: async () => {
        const cancel = onNextReturn(onReturn)
        try {
          await open()
        } catch (error) {
          cancel()
          throw error
        }
      },
    },
  ])
}

async function ask(onReturn: () => void): Promise<boolean> {
  // Read before asking: once the OS can no longer prompt, the request returns
  // at once and the user would see nothing.
  const before = await Location.getForegroundPermissionsAsync()
  const usable = await locationPermission.request()
  const servicesOn = await Location.hasServicesEnabledAsync().catch(() => {
    captureHandledError('[location] read services state')
    return true
  })

  // One dialog at a time; the device switch comes first, since the app's
  // permission is no use without it.
  if (servicesOn === false) {
    offerSettings(
      permissionCopy.deviceLocationOffTitle,
      permissionCopy.locationOffMessage,
      openDeviceLocationSettings,
      onReturn,
    )
  } else if (!usable && !before.canAskAgain) {
    offerSettings(
      permissionCopy.locationDeniedTitle,
      permissionCopy.locationOffMessage,
      () => Linking.openSettings(),
      onReturn,
    )
  }
  return usable
}

let asking: Promise<boolean> | null = null

/**
 * Asks for whatever Location access is missing and resolves whether the app's
 * permission is usable. `onReturn` runs when the user comes back from
 * Settings. Callers that overlap share one prompt.
 */
export function askForLocationAccess(onReturn: () => void): Promise<boolean> {
  asking ??= ask(onReturn).finally(() => {
    asking = null
  })
  return asking
}
