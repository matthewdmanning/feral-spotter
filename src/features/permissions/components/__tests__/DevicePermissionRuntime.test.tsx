import { act, render } from '@testing-library/react-native'
import * as Location from 'expo-location'
import { AppState } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { DevicePermissionRuntime } from '@/src/features/permissions/components/DevicePermissionRuntime'
import { locationPermission } from '@/src/features/permissions/lib/locationPermission'
import { observeDevicePermissions } from '@/src/features/permissions/lib/observeDevicePermissions'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  getForegroundPermissionsAsync: jest.fn(),
}))

jest.mock('@/src/features/permissions/lib/observeDevicePermissions', () => ({
  observeDevicePermissions: jest.fn().mockResolvedValue(undefined),
}))

const locationPermissionResponse = {
  status: Location.PermissionStatus.GRANTED,
  granted: true,
  canAskAgain: true,
  expires: 'never' as const,
}

/**
 * Flow: a signed-in user with a cached older disclosure accepts the new one.
 * The first reading of the device permissions is the baseline; it must run
 * when the current version is accepted, not before, or nothing is recorded.
 */
test('the baseline runs when a signed-in user accepts the current disclosure', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue(locationPermissionResponse)
  jest.mocked(observeDevicePermissions).mockImplementation(async () => {
    await locationPermission.check()
  })
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    configurable: true,
  })
  useAuthStore.setState({ user: { uid: 'u1' } as never })
  useConsentStore.setState({
    accepted: true,
    acceptedVersion: CONSENT_VERSION - 1,
    choicesUid: 'u1',
    activeUid: 'u1',
  })
  await render(<DevicePermissionRuntime />)
  expect(
    useConsentStore.getState().devicePermissionRecords['u1'],
  ).toBeUndefined()
  expect(observeDevicePermissions).not.toHaveBeenCalled()

  await act(async () => {
    useConsentStore.setState({ acceptedVersion: CONSENT_VERSION })
  })

  expect(observeDevicePermissions).toHaveBeenCalledTimes(1)
  expect(useConsentStore.getState().devicePermissionRecords['u1']).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: 'device_location',
        version: CONSENT_VERSION,
        observation: expect.objectContaining({ source: 'baseline' }),
      }),
    ]),
  )
})
