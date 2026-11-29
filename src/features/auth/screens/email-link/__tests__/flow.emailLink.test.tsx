import EmailLinkScreen from '@/src/features/auth/screens/email-link'
import { authProvider } from '@/src/features/auth/lib'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { setConsent } from '@/src/test-utils/consent'
import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { Text } from 'react-native'

/**
 * Flow: Open an email sign-in link (#400)
 * A person taps the sign-in link in their email. The OS opens the app at
 * `/email-link` with the whole link. They must end up signed in without
 * skipping a step: a signed-out user continues into the consent chain exactly
 * as Sign-in does, a new account first gives its name as Registration asks,
 * and an account already signed in goes back to Settings, where its provider
 * switch resumes. The failures the link can bring (another device, a wrong
 * address, an expired link) each get their own message and a way out, and a
 * device that has not accepted the disclosure never signs in from a link.
 *
 * States:
 * - Completing: "Signing you in"; the link is being finished.
 * - Needs email: the link opened on a device that never sent it; asks for
 *   the address.
 * - Mismatch: the address does not belong to the link; can try another.
 * - Invalid: the link expired, was used, or is not a sign-in link; offers
 *   Sign-in (signed out) or Settings (signed in).
 * - Name: a new account is signed in and asked for its name.
 * - Next step: the first unanswered consent step, or Settings when the user
 *   was signed in; no email-link screen is left on the stack.
 * Events: open the link, type the address, tap Try Another Address, type the
 * name, tap Continue / Go to Sign In.
 */

const LINK = 'https://link.example.test/__/auth/links?mode=signIn&oobCode=abc'
const OPEN = `/email-link?link=${encodeURIComponent(LINK)}`

const routes = {
  _layout: () => <Stack />,
  'email-link': EmailLinkScreen,
  'sign-in': () => <Text>Sign in screen</Text>,
  'analytics-consent': () => <Text>Analytics screen</Text>,
  '(home-tabs)/index': () => <Text>Home screen</Text>,
  '(home-tabs)/settings': () => <Text>Settings screen</Text>,
}

let setDisplayName: jest.SpyInstance

beforeEach(async () => {
  setConsent(true)
  setDisplayName = jest.spyOn(authProvider, 'setDisplayName')
  // Signed out, and the auth store told so (the store resets after each test).
  await authProvider.signOut()
})

const signInWithEmail = () =>
  authProvider.signInWithEmail('a@b.com', 'secret').then(() => undefined)

it('signs a returning user in and continues into the consent chain', async () => {
  const complete = jest.spyOn(authProvider, 'completeSignInLink')
  await renderRouter(routes, { initialUrl: OPEN })

  expect(await screen.findByText('Analytics screen')).toBeOnTheScreen()
  expect(complete).toHaveBeenCalledWith(LINK, undefined)
  expect(screen.queryByText('Signing you in')).toBeNull()
})

it('asks a new account for its name before the consent chain', async () => {
  jest
    .spyOn(authProvider, 'completeSignInLink')
    .mockImplementation(async () => {
      await signInWithEmail()
      return { linked: false, isNewUser: true }
    })
  await renderRouter(routes, { initialUrl: OPEN })

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), '  Pat  ')
  await user.press(screen.getByText('Continue'))

  expect(await screen.findByText('Analytics screen')).toBeOnTheScreen()
  expect(setDisplayName).toHaveBeenCalledWith('Pat')
})

it('keeps a new account on the name step when the name is blank', async () => {
  jest
    .spyOn(authProvider, 'completeSignInLink')
    .mockImplementation(async () => {
      await signInWithEmail()
      return { linked: false, isNewUser: true }
    })
  await renderRouter(routes, { initialUrl: OPEN })

  await userEvent.setup().press(await screen.findByText('Continue'))

  expect(setDisplayName).not.toHaveBeenCalled()
  expect(useUIStore.getState().dialog?.title).toBe('Missing name')
  expect(screen.getByLabelText('Name')).toBeOnTheScreen()
})

it('asks for the address on a device that did not send the link', async () => {
  const complete = jest
    .spyOn(authProvider, 'completeSignInLink')
    .mockRejectedValueOnce(new Error('LINK_EMAIL_UNKNOWN'))
  await renderRouter(routes, { initialUrl: OPEN })

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email'), 'a@b.com')
  complete.mockImplementationOnce(async () => {
    await signInWithEmail()
    return { linked: false, isNewUser: false }
  })
  await user.press(screen.getByText('Continue'))

  expect(await screen.findByText('Analytics screen')).toBeOnTheScreen()
  expect(complete).toHaveBeenLastCalledWith(LINK, 'a@b.com')
})

it('lets the user try another address after a mismatch', async () => {
  jest
    .spyOn(authProvider, 'completeSignInLink')
    .mockRejectedValueOnce(new Error('LINK_EMAIL_MISMATCH'))
  await renderRouter(routes, { initialUrl: OPEN })

  expect(await screen.findByText('Different email address')).toBeOnTheScreen()
  await userEvent.setup().press(screen.getByText('Try Another Address'))
  expect(screen.getByLabelText('Email')).toBeOnTheScreen()
})

it('sends a user with an expired link to Sign-in', async () => {
  jest
    .spyOn(authProvider, 'completeSignInLink')
    .mockRejectedValueOnce(
      Object.assign(new Error('expired'), { code: 'auth/expired-action-code' }),
    )
  jest.spyOn(console, 'error').mockImplementation(() => {})
  await renderRouter(routes, { initialUrl: OPEN })

  expect(await screen.findByText('This link no longer works')).toBeOnTheScreen()
  await userEvent.setup().press(screen.getByText('Go to Sign In'))
  expect(await screen.findByText('Sign in screen')).toBeOnTheScreen()
})

it('does not try to complete a URL that is not a sign-in link', async () => {
  const complete = jest.spyOn(authProvider, 'completeSignInLink')
  await renderRouter(routes, {
    initialUrl: `/email-link?link=${encodeURIComponent('https://link.example.test/__/auth/links')}`,
  })

  expect(await screen.findByText('This link no longer works')).toBeOnTheScreen()
  expect(complete).not.toHaveBeenCalled()
})

it('returns a signed-in account to Settings after linking its email', async () => {
  await signInWithEmail()
  const complete = jest.spyOn(authProvider, 'completeSignInLink')
  await renderRouter(routes, { initialUrl: OPEN })

  expect(await screen.findByText('Settings screen')).toBeOnTheScreen()
  expect(complete).toHaveBeenCalledWith(LINK, undefined)
})

it('does not sign anyone in before the device has accepted consent', async () => {
  setConsent(false)
  const complete = jest.spyOn(authProvider, 'completeSignInLink')
  await renderRouter(routes, { initialUrl: OPEN })

  expect(await screen.findByText('Home screen')).toBeOnTheScreen()
  await waitFor(() =>
    expect(useUIStore.getState().dialog?.title).toBe('Finish setup first'),
  )
  expect(complete).not.toHaveBeenCalled()
  await act(async () => {})
})
