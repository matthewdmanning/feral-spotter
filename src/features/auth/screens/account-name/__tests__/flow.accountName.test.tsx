import AccountNameScreen from '@/src/features/auth/screens/account-name'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { setConsent } from '@/src/test-utils/consent'
import { act, screen, userEvent } from '@testing-library/react-native'
import { Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { BackHandler, Platform, Text } from 'react-native'

/**
 * Flow: Give the account a name (#400 follow-up)
 * A signed-in account with no account profile name is asked for one before
 * the rest of the first-run chain: an Apple account whose first
 * authorization returned no name, or any account that lost its name. The step has no back
 * path. Saving publishes the named user, so the gate stops asking, and the
 * user moves on to the next unanswered consent step, or Home.
 *
 * States:
 * - Name step: "What is your name?" with a Name field and Continue.
 * - Refused: a blank name shows "Missing name"; nothing is saved.
 * - Save failed: "Could not save your name"; the step stays.
 * - Next step: the first unanswered consent step, else Home.
 * Events: type the name, tap Continue, press Android Back.
 */

const routes = {
  _layout: () => <Stack />,
  'account-name': AccountNameScreen,
  'analytics-consent': () => <Text>Analytics screen</Text>,
  '(home-tabs)/index': () => <Text>Home screen</Text>,
}

// Android's last-registered-first dispatch, over every real subscriber.
const backHandlers: (() => boolean | null | undefined)[] = []
async function pressBack() {
  let swallowed = false
  await act(async () => {
    for (let i = backHandlers.length - 1; i >= 0 && !swallowed; i--)
      swallowed = !!backHandlers[i]()
  })
  return swallowed
}

let setDisplayName: jest.SpyInstance

beforeEach(async () => {
  setConsent(true)
  useConsentStore.setState({ emailOptIn: false, analyticsAccepted: null })
  backHandlers.length = 0
  jest.replaceProperty(Platform, 'OS', 'android')
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, h) => {
    const handler = h as () => boolean
    backHandlers.push(handler)
    return {
      remove: () => backHandlers.splice(backHandlers.indexOf(handler), 1),
    }
  })
  setDisplayName = jest.spyOn(authProvider, 'setDisplayName')
  // Signed in, with no name.
  await authProvider.signInWithEmail('a@b.com', 'secret')
  await authProvider.setDisplayName('')
  setDisplayName.mockClear()
})

it('saves the trimmed name, publishes the named user and moves on', async () => {
  await renderRouter(routes, { initialUrl: '/account-name' })

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), '  Pat  ')
  await user.press(screen.getByText('Continue'))

  expect(await screen.findByText('Analytics screen')).toBeOnTheScreen()
  expect(setDisplayName).toHaveBeenCalledWith('Pat')
  expect(useAuthStore.getState().user?.displayName).toBe('Pat')
})

it('goes Home when every consent step is answered', async () => {
  useConsentStore.setState({ analyticsAccepted: true })
  await renderRouter(routes, { initialUrl: '/account-name' })

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), 'Pat')
  await user.press(screen.getByText('Continue'))

  expect(await screen.findByText('Home screen')).toBeOnTheScreen()
})

it('refuses an empty or blank name', async () => {
  await renderRouter(routes, { initialUrl: '/account-name' })

  const user = userEvent.setup()
  await user.press(await screen.findByText('Continue'))
  await user.type(screen.getByLabelText('Name'), '   ')
  await user.press(screen.getByText('Continue'))

  expect(setDisplayName).not.toHaveBeenCalled()
  expect(useUIStore.getState().dialog?.title).toBe('Missing name')
  expect(screen.getByLabelText('Name')).toBeOnTheScreen()
})

it('stays on the step when saving fails', async () => {
  setDisplayName.mockRejectedValueOnce(new Error('offline'))
  jest.spyOn(console, 'error').mockImplementation(() => {})
  await renderRouter(routes, { initialUrl: '/account-name' })

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), 'Pat')
  await user.press(screen.getByText('Continue'))

  expect(useUIStore.getState().dialog?.title).toBe('Could not save your name')
  expect(screen.getByLabelText('Name')).toBeOnTheScreen()
})

it('does nothing on Android Back', async () => {
  await renderRouter(routes, { initialUrl: '/account-name' })
  expect(await screen.findByLabelText('Name')).toBeOnTheScreen()

  // The step swallows Back, so the system never leaves the app or pops it.
  expect(await pressBack()).toBe(true)

  expect(screen.getByLabelText('Name')).toBeOnTheScreen()
  expect(screen.queryByText('Home screen')).toBeNull()
})
