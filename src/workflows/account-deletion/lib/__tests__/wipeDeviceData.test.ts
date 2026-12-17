import { useConsentStore } from '@/src/shared/consent/useConsentStore'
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
