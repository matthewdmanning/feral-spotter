import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import { authProvider } from '@/src/features/auth/lib'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: Settings shows the sign-in method (#400)
 * A signed-in user sees how they sign in and the one matching action. A
 * password account can reset its password; a provider account has no app
 * password and no unlink here; its switch to email is in flow.providerSwitch,
 * and without that switch it gets only a hint to delete the account.
 * Why it matters: the wrong action locks a user out or mails a reset to
 * an account with no password.
 *
 * States:
 * - Password: "Signed in with email" and Reset Password.
 * - Confirm: names the masked address; Cancel sends nothing.
 * - Sending: busy; one request.
 * - Sent: "Check your email". Failed: "Could not send the reset email".
 * - Provider: "Signed in with <Provider>"; no Reset Password; the hint only
 *   when the Delete Account card is shown.
 * - Signed out: no card.
 * Events: tap Reset Password, Cancel, confirm, success, failure.
 */

let mockDeleteUrl: string | undefined
jest.mock('@/src/shared/config/constants', () => {
  const actual = jest.requireActual('@/src/shared/config/constants')
  return Object.defineProperty({ ...actual }, 'DELETE_ACCOUNT_URL', {
    get: () => mockDeleteUrl,
    enumerable: true,
  })
})

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const sendReset = jest.fn()
const dialog = () => useUIStore.getState().dialog

const renderSettings = () =>
  render(<AccountScreen />, { wrapper: queryWrapper().wrapper })

beforeEach(async () => {
  mockDeleteUrl = 'https://functions.example.com/deleteAccount'
  sendReset.mockReset().mockResolvedValue(undefined)
  await authProvider.signInWithEmail('jane@example.com', 'secret')
  jest.spyOn(authProvider, 'sendPasswordReset').mockImplementation(sendReset)
})

afterEach(() => {
  jest.restoreAllMocks()
  return authProvider.signOut()
})

it('a password account sees its status and Reset Password only', async () => {
  await renderSettings()
  expect(screen.getByText('Sign-In')).toBeOnTheScreen()
  expect(screen.getByText('Signed in with email')).toBeOnTheScreen()
  expect(
    screen.getByRole('button', { name: 'Reset Password' }),
  ).toBeOnTheScreen()
  expect(screen.queryByText(/unlink|disconnect/i)).toBeNull()
})

it('confirming names the masked address and sends once, then says to check email', async () => {
  await renderSettings()
  await userEvent.press(screen.getByRole('button', { name: 'Reset Password' }))
  expect(screen.getByText(/d\*\*\*@feralspotter\.local/)).toBeOnTheScreen()
  expect(sendReset).not.toHaveBeenCalled()

  await userEvent.press(
    screen.getByRole('button', { name: 'Send Reset Email' }),
  )

  await waitFor(() => expect(dialog()?.title).toBe('Check your email'))
  expect(sendReset).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Reset your password?')).toBeNull()
})

it('Cancel sends nothing', async () => {
  await renderSettings()
  await userEvent.press(screen.getByRole('button', { name: 'Reset Password' }))
  await userEvent.press(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Reset your password?')).toBeNull()
  expect(sendReset).not.toHaveBeenCalled()
})

it('a failed send says so and offers Reset Password again', async () => {
  sendReset.mockRejectedValue(new Error('NO_EMAIL'))
  await renderSettings()
  await userEvent.press(screen.getByRole('button', { name: 'Reset Password' }))
  await userEvent.press(
    screen.getByRole('button', { name: 'Send Reset Email' }),
  )

  await waitFor(() =>
    expect(dialog()?.title).toBe('Could not send the reset email'),
  )
  expect(
    screen.getByRole('button', { name: 'Reset Password' }),
  ).toBeOnTheScreen()
})

it.each([
  ['google', 'Google'],
  ['apple', 'Apple'],
  ['facebook', 'Facebook'],
] as const)(
  'a %s account sees its provider, no reset, no unlink, and the hint while the switch is off',
  async (id, name) => {
    jest.spyOn(authProvider, 'signInMethod').mockReturnValue(id)
    await renderSettings()
    expect(screen.getByText(`Signed in with ${name}`)).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Reset Password' })).toBeNull()
    expect(
      screen.queryByRole('button', { name: /unlink|disconnect/i }),
    ).toBeNull()
    expect(
      screen.getByText(`To disconnect ${name}, delete your account.`),
    ).toBeOnTheScreen()
  },
)

it('a provider account sees no hint when account deletion is off', async () => {
  mockDeleteUrl = undefined
  jest.spyOn(authProvider, 'signInMethod').mockReturnValue('google')
  await renderSettings()
  expect(screen.getByText('Signed in with Google')).toBeOnTheScreen()
  expect(screen.queryByText(/delete your account/)).toBeNull()
})

it('signed out shows no card', async () => {
  await authProvider.signOut()
  await renderSettings()
  expect(screen.queryByText('Sign-In')).toBeNull()
})
