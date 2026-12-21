import { act, screen, userEvent } from '@testing-library/react-native'
import { Stack } from 'expo-router'
import { renderRouter, testRouter } from 'expo-router/testing-library'
import SettingsTab from '@/src/app/(home-tabs)/settings'
import DataAgreementRoute from '@/src/app/data-agreement'
import AccountRoute from '@/src/app/settings/account'
import PreferencesRoute from '@/src/app/settings/preferences'
import PrivacyRoute from '@/src/app/settings/privacy'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useDevicePreferencesStore } from '@/src/shared/hooks/useDevicePreferencesStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { setConsent } from '@/src/test-utils/consent'

/**
 * Flow: Settings tab opens each Settings page
 * A user on the Settings tab taps Account, Privacy and Data, or Preferences
 * and lands on that page; from Privacy and Data they open the Data Usage
 * Agreement. Why it matters: a typo in a path, or a route file moved without
 * its row, leaves a dead row that opens nothing.
 *
 * States:
 * - Settings tab: three page rows, each with its value; the version footer.
 * - Account page: the Communications card.
 * - Privacy and Data page: the Usage Analytics switch.
 * - Preferences page: the Look and Feel card.
 * - Data Usage Agreement: over Privacy and Data.
 * Events: tap a page row, tap the Data Usage Agreement link, Back.
 */

// The app's own route modules: a moved file fails the import.
const routes = {
  _layout: () => <Stack />,
  '(home-tabs)/settings': SettingsTab,
  'settings/account': AccountRoute,
  'settings/privacy': PrivacyRoute,
  'settings/preferences': PreferencesRoute,
  'data-agreement': DataAgreementRoute,
}

const openSettings = () =>
  renderRouter(routes, {
    initialUrl: '/settings',
    wrapper: queryWrapper().wrapper,
  })

beforeEach(() => {
  setConsent(true)
  useUIStore.setState({ isOnline: true })
})

const pageRows = [
  ['Account', '/settings/account', 'Communications'],
  ['Privacy and Data', '/settings/privacy', 'Usage Analytics'],
  ['Preferences', '/settings/preferences', 'Look and Feel'],
] as const

it.each(pageRows)(
  'the %s row opens its page',
  async (row, pathname, heading) => {
    await openSettings()

    await userEvent.press(screen.getByRole('button', { name: row }))

    expect(screen).toHavePathname(pathname)
    expect(screen.getByText(heading)).toBeOnTheScreen()
  },
)

it.each(pageRows)('Back from %s returns to Settings', async (row) => {
  await openSettings()
  await userEvent.press(screen.getByRole('button', { name: row }))

  await testRouter.back('/settings')

  expect(screen.getByRole('button', { name: row })).toBeOnTheScreen()
})

it('Privacy and Data opens the Data Usage Agreement', async () => {
  await openSettings()
  await userEvent.press(
    screen.getByRole('button', { name: 'Privacy and Data' }),
  )

  await userEvent.press(
    screen.getByRole('link', { name: 'Data Usage Agreement' }),
  )

  expect(screen).toHavePathname('/data-agreement')
})

it('each row shows its current value, and follows a change', async () => {
  useConsentStore.setState({ analyticsAccepted: false })
  useDevicePreferencesStore.getState().setThemeMode('dark')
  await openSettings()

  expect(screen.getByText('Dark theme')).toBeOnTheScreen()
  expect(screen.getByText('Usage Analytics off')).toBeOnTheScreen()

  await act(async () =>
    useDevicePreferencesStore.getState().setThemeMode('light'),
  )
  expect(screen.getByText('Light theme')).toBeOnTheScreen()
})
