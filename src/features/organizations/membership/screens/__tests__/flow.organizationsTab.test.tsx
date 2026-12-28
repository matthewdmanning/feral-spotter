import { act, screen, userEvent } from '@testing-library/react-native'
import { Text } from 'react-native'
import { router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import HomeTabsLayout from '@/src/app/(home-tabs)/_layout'
import OrganizationsLayout from '@/src/app/(home-tabs)/organizations/_layout'
import OrganizationsRoute from '@/src/app/(home-tabs)/organizations'
import OrganizationSharingRoute from '@/src/app/organization-sharing'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { fakeOrganizationsService } from '@/src/test-utils/organizationsService'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { setConsent } from '@/src/test-utils/consent'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: Organizations is its own tab
 * A member opens the Organizations tab and sees their memberships. With the
 * feature off, the tab and its routes do not exist. Why it matters: the
 * route moved out of Settings into the tab group, and a route left behind
 * or an open guard would strand a user or leak a hidden feature.
 *
 * States:
 * - Sightings tab: where the user starts.
 * - Organizations tab: the memberships list (empty here).
 * - Organization Sharing: over the tab, opened from its row.
 * - Feature off: the Organizations route is not reachable.
 * Events: switch to the Organizations tab, tap Organization Sharing.
 */

// The gate has its own model test; here the tabs are simply open.
jest.mock('@/src/features/auth/hooks/useEntryGate', () => ({
  useEntryGate: () => true,
}))

const routes = {
  '(home-tabs)/_layout': HomeTabsLayout,
  '(home-tabs)/index': () => <Text>Home</Text>,
  '(home-tabs)/feral-reports': () => <Text>Sightings list</Text>,
  '(home-tabs)/settings': () => <Text>Settings hub</Text>,
  '(home-tabs)/organizations/_layout': OrganizationsLayout,
  '(home-tabs)/organizations/index': OrganizationsRoute,
  'organization-sharing': OrganizationSharingRoute,
}

beforeEach(async () => {
  setConsent(true)
  useUIStore.setState({ isOnline: true })
  useAuthStore.setState({
    user: { uid: 'member', email: 'member@example.test', displayName: 'Mo' },
    isReady: true,
  })
  await fakeOrganizationsService(() => ({
    status: 200,
    body: { memberships: [] },
  }))
})

const render = () =>
  renderRouter(routes, {
    initialUrl: '/feral-reports',
    wrapper: queryWrapper().wrapper,
  })

itSlow(
  'the Organizations tab shows the memberships while the feature is on',
  async () => {
    useOrganizationsFlag.setState({ enabled: true })
    await render()

    await act(async () => router.navigate('/organizations'))

    expect(screen).toHavePathname('/organizations')
    expect(
      await screen.findByText('No memberships or pending requests.'),
    ).toBeOnTheScreen()
  },
)

it('with the feature off, the Organizations route is not reachable', async () => {
  useOrganizationsFlag.setState({ enabled: false })
  await render()

  await act(async () => router.navigate('/organizations'))

  expect(screen).not.toHavePathname('/organizations')
})

it('the Organizations tab opens Organization Sharing', async () => {
  useOrganizationsFlag.setState({ enabled: true })
  await render()
  await act(async () => router.navigate('/organizations'))

  await userEvent.press(
    await screen.findByRole('button', { name: 'Organization Sharing' }),
  )

  expect(screen).toHavePathname('/organization-sharing')
})
