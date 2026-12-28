import { act, screen, userEvent } from '@testing-library/react-native'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { BackHandler, Platform, Pressable, Text } from 'react-native'
import HomeTabsLayout from '@/src/app/(home-tabs)/_layout'
import SettingsTab from '@/src/app/(home-tabs)/settings'
import AccountRoute from '@/src/app/settings/account'
import PrivacyRoute from '@/src/app/settings/privacy'
import OrganizationSharingRoute from '@/src/app/organization-sharing'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: Back from the Settings hub returns to the previous screen
 * A user opens Settings from another tab and may visit a Settings page, then
 * presses Android Back on the hub. Or they open Organization Sharing from
 * "Configure Shared Fields" on Submission Details and press Back there.
 * They must land where they came from, never on a Settings page
 * and never on an unrelated Home tab. Why it matters: the tab navigator's
 * default sends Back to Home, so a user who came from Sightings or a
 * Sighting in progress loses their place.
 *
 * States:
 * - Sightings tab, or Submission Details.
 * - Settings hub: the three page rows.
 * - Account page: over the hub.
 * - Organization Sharing: pushed over Submission Details.
 * Events: switch tabs, tap the Settings link, tap a page row, Android Back.
 */

// The gate has its own model test; here the tabs are simply open.
jest.mock('@/src/features/auth/hooks/useEntryGate', () => ({
  useEntryGate: () => true,
}))

// Android's last-registered-first dispatch, over every real subscriber.
const backHandlers: (() => boolean | null | undefined)[] = []
async function pressBack() {
  await act(async () => {
    for (let i = backHandlers.length - 1; i >= 0; i--)
      if (backHandlers[i]()) return
  })
}

beforeEach(() => {
  backHandlers.length = 0
  jest.replaceProperty(Platform, 'OS', 'android')
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, h) => {
    const handler = h as () => boolean
    backHandlers.push(handler)
    return {
      remove: () => {
        const index = backHandlers.indexOf(handler)
        if (index >= 0) backHandlers.splice(index, 1)
      },
    }
  })
})

const routes = {
  _layout: () => <Stack />,
  '(home-tabs)/_layout': HomeTabsLayout,
  '(home-tabs)/index': () => <Text>Home</Text>,
  '(home-tabs)/feral-reports': () => <Text>Sightings list</Text>,
  '(home-tabs)/settings': SettingsTab,
  'settings/account': AccountRoute,
  'settings/privacy': PrivacyRoute,
  'organization-sharing': OrganizationSharingRoute,
  // Submission Details' sharing card pushes Organization Sharing, as
  // SubmissionOrganizations does.
  'submission/create': () => (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push('/organization-sharing')}
    >
      <Text>Configure Shared Fields</Text>
    </Pressable>
  ),
}

const render = (initialUrl: string) =>
  renderRouter(routes, { initialUrl, wrapper: queryWrapper().wrapper })

itSlow(
  'from another tab, Back skips the visited page and returns to that tab',
  async () => {
    await render('/feral-reports')
    await act(async () => router.navigate('/settings'))
    await userEvent.press(screen.getByRole('button', { name: 'Account' }))
    expect(screen).toHavePathname('/settings/account')

    await pressBack()
    expect(screen).toHavePathname('/settings')

    await pressBack()
    expect(screen).toHavePathname('/feral-reports')
  },
)

itSlow('from Submission Details, Back returns to the Sighting', async () => {
  await render('/feral-reports')
  await act(async () => router.push('/submission/create'))
  await userEvent.press(
    screen.getByRole('link', { name: 'Configure Shared Fields' }),
  )
  expect(screen).toHavePathname('/organization-sharing')

  await pressBack()

  expect(screen).toHavePathname('/submission/create')
})
