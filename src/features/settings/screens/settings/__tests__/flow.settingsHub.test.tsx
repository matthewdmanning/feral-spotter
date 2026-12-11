import { screen, userEvent } from '@testing-library/react-native'
import { Stack } from 'expo-router'
import { renderRouter, testRouter } from 'expo-router/testing-library'
import SettingsTab from '@/src/app/(home-tabs)/settings'
import DataAgreementRoute from '@/src/app/data-agreement'
import OrganizationsRoute from '@/src/app/organizations'
import AccountRoute from '@/src/app/settings/account'
import PreferencesRoute from '@/src/app/settings/preferences'
import PrivacyRoute from '@/src/app/settings/privacy'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { fakeOrganizationsService } from '@/src/test-utils/organizationsService'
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
 * - Settings tab: three page rows; the version.
 * - Account page: the Communications card.
 * - Privacy and Data page: the Policies card.
 * - Preferences page: the Look and Feel card.
 * - Data Usage Agreement: over Privacy and Data.
 * - Organization memberships: over Account, while organizations are offered.
 * Events: tap a page row, tap the Data Usage Agreement link, tap Manage
 * Memberships, Back.
 */

// The app's own route modules: a moved file fails the import.
const routes = {
  _layout: () => <Stack />,
  '(home-tabs)/settings': SettingsTab,
  'settings/account': AccountRoute,
  'settings/privacy': PrivacyRoute,
  'settings/preferences': PreferencesRoute,
  'data-agreement': DataAgreementRoute,
  'organizations/index': OrganizationsRoute,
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
  ['Privacy and Data', '/settings/privacy', 'Policies'],
  ['Preferences', '/settings/preferences', 'Look and Feel'],
] as const

it.each(pageRows)(
  'the %s row opens its page',
  async (row, pathname, heading) => {
    await openSettings()

    await userEvent.press(screen.getByRole('link', { name: row }))

    expect(screen).toHavePathname(pathname)
    expect(screen.getByText(heading)).toBeOnTheScreen()
  },
)

it.each(pageRows)('Back from %s returns to Settings', async (row) => {
  await openSettings()
  await userEvent.press(screen.getByRole('link', { name: row }))

  await testRouter.back('/settings')

  expect(screen.getByRole('link', { name: row })).toBeOnTheScreen()
})

it('Account opens organization memberships while organizations are offered', async () => {
  useOrganizationsFlag.setState({ enabled: true })
  useAuthStore.setState({
    user: { uid: 'member', email: 'member@example.test', displayName: 'Mo' },
    isReady: true,
  })
  await fakeOrganizationsService(() => ({
    status: 200,
    body: { memberships: [] },
  }))
  await openSettings()
  await userEvent.press(screen.getByRole('link', { name: 'Account' }))

  await userEvent.press(
    screen.getByRole('link', { name: 'Manage Memberships' }),
  )

  expect(screen).toHavePathname('/organizations')
  expect(
    await screen.findByText('No memberships or pending requests.'),
  ).toBeOnTheScreen()
})

it('Privacy and Data opens the Data Usage Agreement', async () => {
  await openSettings()
  await userEvent.press(screen.getByRole('link', { name: 'Privacy and Data' }))

  await userEvent.press(
    screen.getByRole('link', { name: 'Data Usage Agreement' }),
  )

  expect(screen).toHavePathname('/data-agreement')
})
