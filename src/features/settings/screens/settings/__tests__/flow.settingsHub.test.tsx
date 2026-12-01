import { authProvider } from '@/src/features/auth/lib'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import { userEvent } from '@testing-library/react-native'
import { Stack } from 'expo-router'
import { renderRouter, screen, testRouter } from 'expo-router/testing-library'
import SettingsScreen from '@/src/features/settings/screens/settings'
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import PreferencesScreen from '@/src/features/settings/screens/settings/PreferencesScreen'
import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { navigationCopy } from '@/src/shared/config/text'
import { queryWrapper } from '@/src/test-utils/queryClient'

jest.mock('@/src/features/auth/hooks/useEntryGate', () => ({
  useEntryGate: jest.fn(() => true),
}))

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}))

/**
 * Flow: Settings tab opens each Settings page
 * A signed-in user on the Settings tab taps Account, Privacy and Data, or
 * Preferences. Each row must open its real page, and Back must return to
 * Settings. A dead route leaves the user unable to open that page.
 *
 * States:
 * - Settings tab: three page rows; the version card.
 * - Page opened: the real route screen is visible once.
 * Events: tap a page row, Back.
 */

beforeEach(async () => {
  await useConsentStore.persist.rehydrate()
  useConsentStore.setState({
    accepted: true,
    acceptedVersion: CONSENT_VERSION,
    acceptedAt: new Date().toISOString(),
  })
  await authProvider.registerWithEmail(
    'settings@example.com',
    'secret',
    'Settings User',
  )
  useConsentStore.getState().setAnalyticsAccepted(false)
})

afterEach(() => authProvider.signOut())

const routes = {
  _layout: () => <Stack />,
  settings: SettingsScreen,
  'settings/account': AccountScreen,
  'settings/privacy': PrivacyScreen,
  'settings/preferences': PreferencesScreen,
}

const settingsPages = [
  {
    label: navigationCopy.settingsAccount,
    pathname: '/settings/account',
    heading: settingsCopy.communications,
  },
  {
    label: navigationCopy.settingsPrivacy,
    pathname: '/settings/privacy',
    heading: settingsCopy.policies,
  },
  {
    label: navigationCopy.settingsPreferences,
    pathname: '/settings/preferences',
    heading: settingsCopy.appearance,
  },
]

it('opens each Settings page and Back returns to Settings', async () => {
  const result = await renderRouter(routes, {
    initialUrl: '/settings',
    wrapper: queryWrapper().wrapper,
  })
  const user = userEvent.setup()

  for (const { label, pathname, heading } of settingsPages) {
    await user.press(screen.getByRole('link', { name: label }))

    expect(result.getPathname()).toBe(pathname)
    expect(screen.getByRole('header', { name: heading })).toBeOnTheScreen()
    expect(result.getRouterState()?.routes[0]?.state?.routes).toHaveLength(2)

    await testRouter.back('/settings')
    expect(
      screen.getByRole('header', { name: navigationCopy.settings }),
    ).toBeOnTheScreen()
  }
})
