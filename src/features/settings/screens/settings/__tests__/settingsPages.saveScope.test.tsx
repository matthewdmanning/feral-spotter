import { render, screen, userEvent } from '@testing-library/react-native'
import { router } from 'expo-router'
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import PreferencesScreen from '@/src/features/settings/screens/settings/PreferencesScreen'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { mountFlagSdk, unmountFlagSdks } from '@/src/test-utils/posthogFlags'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}))

const mutableFeatureFlags = FEATURE_FLAGS as {
  experimentalCamera: boolean
  emailUpdates: boolean
  organizations: boolean
}
const originalFlags = { ...mutableFeatureFlags }

afterEach(async () => {
  Object.assign(mutableFeatureFlags, originalFlags)
  await unmountFlagSdks()
})

it.each([
  // build flag, analytics consent, PostHog rollout → entry shown
  [false, false, true, false],
  [true, false, false, true],
  [false, true, true, true],
  [false, true, false, false],
  [true, true, false, false],
  [true, true, true, true],
])(
  'build flag %s, analytics consent %s, rollout %s: Organizations shown is %s',
  async (build, analytics, rollout, shown) => {
    mutableFeatureFlags.organizations = build
    useConsentStore.getState().bindChoicesTo('account')
    useConsentStore.setState({
      accepted: true,
      acceptedVersion: CONSENT_VERSION,
      analyticsAccepted: analytics,
    })
    mountFlagSdk({ Organizations: rollout })
    useOrganizationsFlag.setState({ enabled: false })
    await useOrganizationsFlag.getState().refresh()
    await render(<AccountScreen />, { wrapper: queryWrapper().wrapper })
    expect(screen.queryByText('Organizations') !== null).toBe(shown)
  },
)

it('applies a photo toggle and an instant choice to their stores at once', async () => {
  mutableFeatureFlags.emailUpdates = true
  useAuthStore.setState({
    user: { uid: 'owner', email: 'observer@example.test' },
    isReady: true,
  })
  const initial = useSettingsStore.getState().settings.keep_photos_on_device
  const user = userEvent.setup()
  const account = await render(<AccountScreen />, {
    wrapper: queryWrapper().wrapper,
  })
  await user.press(screen.getByRole('button', { name: 'Subscribe' }))
  expect(useConsentStore.getState().emailOptIn).toBe(true)
  await account.unmount()
  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })
  await user.press(
    screen.getByRole('switch', { name: 'Keep Photos on Device' }),
  )
  expect(useSettingsStore.getState().settings.keep_photos_on_device).toBe(
    !initial,
  )
  expect(
    screen.queryByRole('button', { name: 'Save photo settings' }),
  ).toBeNull()
  expect(router.back).not.toHaveBeenCalled()
})

it('saves each capture priority as its native mapping at once', async () => {
  useSettingsStore.setState((state) => ({
    settings: {
      ...state.settings,
      camera_max_detail: true,
      camera_motion_priority: true,
    },
  }))
  const user = userEvent.setup()
  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })

  expect(screen.getByText('Capture Priority')).toBeOnTheScreen()
  expect(screen.queryByText('Maximum Detail')).toBeNull()
  expect(screen.queryByText('Motion Priority')).toBeNull()
  expect(screen.queryByText('Disable Low-Light Boost')).toBeNull()

  const saved = () => {
    const { camera_max_detail, camera_motion_priority } =
      useSettingsStore.getState().settings
    return { camera_max_detail, camera_motion_priority }
  }
  await user.press(screen.getByRole('button', { name: 'Speed' }))
  expect(saved()).toEqual({
    camera_max_detail: false,
    camera_motion_priority: true,
  })
  await user.press(screen.getByRole('button', { name: 'Balanced' }))
  expect(saved()).toEqual({
    camera_max_detail: true,
    camera_motion_priority: true,
  })
  await user.press(screen.getByRole('button', { name: 'Quality' }))
  expect(saved()).toEqual({
    camera_max_detail: true,
    camera_motion_priority: false,
  })
})

it('hides capture priority when the experimental camera flag is off', async () => {
  mutableFeatureFlags.experimentalCamera = false

  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })

  expect(screen.queryByText('Capture Priority')).toBeNull()
})

it('turning Usage Analytics off applies at once and queues the record', async () => {
  useConsentStore.getState().bindChoicesTo('owner')
  useConsentStore.setState({ analyticsAccepted: true, pendingRecords: [] })
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })

  await userEvent.press(screen.getByRole('switch', { name: 'Usage Analytics' }))

  const { analyticsAccepted, pendingRecords } = useConsentStore.getState()
  expect(analyticsAccepted).toBe(false)
  expect(pendingRecords.at(-1)).toMatchObject({
    kind: 'analytics',
    granted: false,
  })
})
