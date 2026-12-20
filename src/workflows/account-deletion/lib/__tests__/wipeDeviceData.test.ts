import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useDevicePreferencesStore } from '@/src/shared/hooks/useDevicePreferencesStore'
import { getHapticsEnabled } from '@/src/shared/lib/haptics'
import { wipeDeviceData } from '@/src/workflows/account-deletion/lib/accountDeletion'

/**
 * Catches: account deletion leaving a device permission history, its
 * installation id or its unsent records on the device after the account is gone.
 */
test('wiping the device forgets the device permission history', async () => {
  useConsentStore.setState({
    permissionInstallationIds: { u1: 'install' },
    devicePermissionStatuses: { u1: { device_camera: 'authorized' } },
    devicePermissionRecords: { u1: [{} as never] },
  })

  await wipeDeviceData()

  const state = useConsentStore.getState()
  expect(state.permissionInstallationIds).toEqual({})
  expect(state.devicePermissionStatuses).toEqual({})
  expect(state.devicePermissionRecords).toEqual({})
})

/**
 * Catches: Settings still showing Dark and haptics off after Delete My
 * Account, while the device has gone back to its defaults.
 */
test('wiping the device resets the theme and haptics the store shows', async () => {
  useDevicePreferencesStore.getState().setThemeMode('dark')
  useDevicePreferencesStore.getState().setHapticsOn(false)

  await wipeDeviceData()

  const state = useDevicePreferencesStore.getState()
  expect(state.themeMode).toBe('system')
  expect(state.hapticsOn).toBe(getHapticsEnabled())
  expect(state.hapticsOn).toBe(true)
})
