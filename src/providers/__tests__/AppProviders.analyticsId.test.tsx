import { act, render, waitFor } from '@testing-library/react-native'
import { AppProviders } from '@/src/providers/AppProviders'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { setConsent } from '@/src/test-utils/consent'

/**
 * Delete My Data gives the account a new analytics id (#537). Catches: the
 * send gate still matching the erased id after the epoch rises, so events go
 * out under an id PostHog drops; the gate matching the new id before the
 * device identified as it; a mounted session that never re-identifies after
 * the epoch rises (a deletion on another device, or this one).
 */

let mockDistinctId: string
let mockAllows: (sdk: unknown) => boolean
const mockSync = jest.fn()
const mockSdk = {
  ready: () => Promise.resolve(),
  getDistinctId: () => mockDistinctId,
  register: jest.fn(),
  capture: jest.fn(),
  captureException: jest.fn(),
  screen: jest.fn(),
  reloadFeatureFlagsAsync: () => Promise.resolve(),
  getFeatureFlagResult: () => undefined,
}

jest.mock('@/src/shared/analytics/posthogClient', () => ({
  ...jest.requireActual('@/src/shared/analytics/posthogClient'),
  openPostHogClient: (
    _key: string,
    _host: string,
    _options: unknown,
    allows: (sdk: unknown) => boolean,
  ) => {
    mockAllows = allows
    return mockSdk
  },
  closePostHogClient: jest.fn(),
  registerDeviceProperties: jest.fn(),
  syncPostHogIdentity: (...args: unknown[]) => mockSync(...args),
}))
jest.mock('expo-constants', () => {
  const actual = jest.requireActual('expo-constants')
  return {
    ...actual,
    __esModule: true,
    default: {
      ...actual.default,
      expoConfig: {
        extra: {
          posthogProjectToken: 'public-project-token',
          posthogHost: 'https://posthog.example.com',
        },
      },
    },
  }
})
jest.mock('posthog-react-native', () => ({
  ...jest.requireActual('posthog-react-native'),
  PostHogProvider: ({ children }: { children: unknown }) => children,
  usePostHog: () => mockSdk,
}))
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  useSegments: () => [],
  useFocusEffect: jest.fn(),
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}))

let uid: string

beforeEach(async () => {
  await authProvider.signInWithEmail('a@example.com', 'password')
  uid = authProvider.getCurrentUser()!.uid
  mockDistinctId = uid
  setConsent(true)
  useConsentStore.setState({
    activeUid: uid,
    choicesUid: uid,
    analyticsAccepted: true,
    verifiedUid: uid,
    analyticsEpoch: 0,
  })
  useAuthStore.setState({ user: { uid, email: null }, isReady: true })
})

afterEach(() => authProvider.signOut())

it('identifies under the epoch’s id and gates sending on it, and follows a rising epoch', async () => {
  await render(<AppProviders>{null}</AppProviders>)
  await waitFor(() => expect(mockSync).toHaveBeenCalledWith(mockSdk, uid))

  // Gate opens under the identity the device holds, and not under another id.
  mockDistinctId = uid
  expect(mockAllows(mockSdk)).toBe(true)
  mockDistinctId = `${uid}~1`
  expect(mockAllows(mockSdk)).toBe(false)

  await act(async () => {
    useConsentStore.getState().noteAnalyticsEpoch(uid, 1)
  })

  await waitFor(() =>
    expect(mockSync).toHaveBeenLastCalledWith(mockSdk, `${uid}~1`),
  )
  // The erased id no longer passes; the new one does once the device holds it.
  mockDistinctId = uid
  expect(mockAllows(mockSdk)).toBe(false)
  mockDistinctId = `${uid}~1`
  expect(mockAllows(mockSdk)).toBe(true)
})
