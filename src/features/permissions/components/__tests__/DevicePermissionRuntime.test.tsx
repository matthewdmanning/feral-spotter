import { act, render } from '@testing-library/react-native'
import { AppState } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { DevicePermissionRuntime } from '@/src/features/permissions/components/DevicePermissionRuntime'
import { observeDevicePermissions } from '@/src/features/permissions/lib/observeDevicePermissions'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

jest.mock('@/src/features/permissions/lib/observeDevicePermissions', () => ({
  observeDevicePermissions: jest.fn().mockResolvedValue(undefined),
}))

/**
 * Flow: a signed-in user with a cached older disclosure accepts the new one.
 * The first reading of the device permissions is the baseline; it must run
 * when the current version is accepted, not before, or nothing is recorded.
 */
test('the baseline runs when a signed-in user accepts the current disclosure', async () => {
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
  expect(observeDevicePermissions).not.toHaveBeenCalled()

  await act(async () => {
    useConsentStore.setState({ acceptedVersion: CONSENT_VERSION })
  })

  expect(observeDevicePermissions).toHaveBeenCalledTimes(1)
})
