import { render, screen, userEvent } from '@testing-library/react-native'
import * as Haptics from 'expo-haptics'
import { UnistylesRuntime } from 'react-native-unistyles'
import { getThemeMode, resolveSystemTheme } from '@/src/shared/config/unistyles'
import { getHapticsEnabled } from '@/src/shared/lib/haptics'
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import PreferencesScreen from '@/src/features/settings/screens/settings/PreferencesScreen'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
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
  organizations: boolean
}
const originalFlags = { ...mutableFeatureFlags }

afterEach(async () => {
  Object.assign(mutableFeatureFlags, originalFlags)
  await unmountFlagSdks()
})

it.each([
  // build flag, analytics consent, PostHog rollout → entry shown.
  // The full flag rule table lives in organizationsFlag.test.ts; the page
  // only follows `enabled`, so one on row and one off row cover it.
  [false, true, false, false],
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

it('applies Keep Photos on Device immediately', async () => {
  const initial = useSettingsStore.getState().settings.keep_photos_on_device
  const user = userEvent.setup()
  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })
  await user.press(
    screen.getByRole('switch', { name: 'Keep Photos on Device' }),
  )
  expect(useSettingsStore.getState().settings.keep_photos_on_device).toBe(
    !initial,
  )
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
  await user.press(screen.getByRole('radio', { name: 'Speed' }))
  expect(saved()).toEqual({
    camera_max_detail: false,
    camera_motion_priority: true,
  })
  await user.press(screen.getByRole('radio', { name: 'Balanced' }))
  expect(saved()).toEqual({
    camera_max_detail: true,
    camera_motion_priority: true,
  })
  await user.press(screen.getByRole('radio', { name: 'Quality' }))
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

it('Usage Analytics applies each change at once and queues its record', async () => {
  useConsentStore.getState().bindChoicesTo('owner')
  useConsentStore.setState({ analyticsAccepted: true, pendingRecords: [] })
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
  const toggle = () =>
    userEvent.press(screen.getByRole('switch', { name: 'Usage Analytics' }))

  await toggle()
  expect(useConsentStore.getState().analyticsAccepted).toBe(false)
  expect(useConsentStore.getState().pendingRecords.at(-1)).toMatchObject({
    kind: 'analytics',
    granted: false,
  })

  // The first-run choice is reversible here, both ways.
  await toggle()
  expect(useConsentStore.getState().analyticsAccepted).toBe(true)
  expect(useConsentStore.getState().pendingRecords.at(-1)).toMatchObject({
    kind: 'analytics',
    granted: true,
  })
})

it('each Theme choice is saved and applied at once', async () => {
  // Unistyles' mock runtime ignores setTheme; watch what the app asks for.
  const applied = jest.spyOn(UnistylesRuntime, 'setTheme')
  const user = userEvent.setup()
  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })

  for (const [label, mode] of [
    ['Dark', 'dark'],
    ['Light', 'light'],
    ['System', 'system'],
  ] as const) {
    await user.press(screen.getByRole('radio', { name: label }))
    expect(screen.getByRole('radio', { name: label })).toBeChecked()
    expect(getThemeMode()).toBe(mode)
    expect(applied).toHaveBeenLastCalledWith(
      mode === 'system' ? resolveSystemTheme() : mode,
    )
  }
})

it('Haptic Feedback is saved at once, and off gives no feedback', async () => {
  const selection = jest.spyOn(Haptics, 'selectionAsync')
  const user = userEvent.setup()
  await render(<PreferencesScreen />, { wrapper: queryWrapper().wrapper })
  const haptics = () =>
    user.press(screen.getByRole('switch', { name: 'Haptic Feedback' }))

  await haptics()
  expect(getHapticsEnabled()).toBe(false)
  expect(selection).not.toHaveBeenCalled()

  await haptics()
  expect(getHapticsEnabled()).toBe(true)
  expect(selection).toHaveBeenCalledTimes(1)
})

it('shows no Privacy Policy or Data Policy link before they are published', async () => {
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
  expect(
    screen.getByRole('link', { name: 'Data Usage Agreement' }),
  ).toBeOnTheScreen()
  expect(screen.queryByRole('link', { name: 'Privacy Policy' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Data Policy' })).toBeNull()
})
