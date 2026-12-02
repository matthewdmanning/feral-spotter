import {
  PermissionStatus,
  getForegroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  type LocationPermissionResponse,
} from 'expo-location'
import { Platform } from 'react-native'
import {
  isUsable,
  locationPermission,
} from '@/src/features/permissions/lib/locationPermission'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
}))

/** A complete expo-location response; tests override only what they test. */
const response = (
  patch: Partial<LocationPermissionResponse>,
): LocationPermissionResponse => ({
  status: patch.granted ? PermissionStatus.GRANTED : PermissionStatus.DENIED,
  expires: 'never',
  canAskAgain: true,
  granted: false,
  ...patch,
})

describe('locationPermission.isUsable (#358)', () => {
  const originalOS = Platform.OS

  afterEach(() => {
    Platform.OS = originalOS
  })

  it('gates when not granted at all', () => {
    expect(isUsable(response({ granted: false }))).toBe(false)
  })

  it('is usable on Android with fine accuracy', () => {
    Platform.OS = 'android'
    expect(
      isUsable(response({ granted: true, android: { accuracy: 'fine' } })),
    ).toBe(true)
  })

  it('gates Android coarse-only ("Approximate") access — #66', () => {
    Platform.OS = 'android'
    expect(
      isUsable(response({ granted: true, android: { accuracy: 'coarse' } })),
    ).toBe(false)
  })

  it('does NOT gate iOS "reduced" accuracy — real, working state unlike Android coarse', () => {
    Platform.OS = 'ios'
    expect(
      isUsable(
        response({
          granted: true,
          ios: { accuracy: 'reduced', scope: 'whenInUse' },
        }),
      ),
    ).toBe(true)
  })
})

it('records native accuracy changes and request outcomes under the active disclosure', async () => {
  const uid = 'permission-owner'
  useAuthStore.setState({ user: { uid, email: null } })
  useConsentStore.getState().markAccepted()
  useConsentStore.getState().bindChoicesTo(uid)
  const fine = response({ granted: true, android: { accuracy: 'fine' } })
  const coarse = response({ granted: true, android: { accuracy: 'coarse' } })
  jest
    .mocked(getForegroundPermissionsAsync)
    .mockResolvedValueOnce(fine)
    .mockResolvedValueOnce(fine)
    .mockResolvedValue(coarse)
  jest.mocked(requestForegroundPermissionsAsync).mockResolvedValue(fine)
  const originalOS = Platform.OS
  Platform.OS = 'android'
  try {
    await expect(locationPermission.check()).resolves.toBe(true)
    await expect(locationPermission.check()).resolves.toBe(true)
    await expect(locationPermission.check()).resolves.toBe(false)
    await expect(locationPermission.request()).resolves.toBe(true)

    const records = useConsentStore.getState().devicePermissionRecords[uid]
    expect(
      records.map(({ version, observation }) => [
        version,
        observation.source,
        observation.status,
      ]),
    ).toEqual([
      [CONSENT_VERSION, 'baseline', 'granted:fine:unknown-scope:askable'],
      [CONSENT_VERSION, 'change', 'granted:coarse:unknown-scope:askable'],
      [CONSENT_VERSION, 'request', 'granted:fine:unknown-scope:askable'],
    ])
  } finally {
    Platform.OS = originalOS
  }
})
