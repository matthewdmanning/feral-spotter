import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { http, HttpResponse } from 'msw'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { EmailSubscriptionRuntime } from '@/src/features/permissions/components/EmailSubscriptionRuntime'
import SettingsScreen from '@/src/features/settings/screens/settings'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { AlertHost } from '@/src/shared/ui/organisms/AlertHost'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { server } from '@/src/test-utils/mswServer'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: Communications card in Settings
 * A signed-in user manages Email Updates from Settings. With an address on
 * the account they see it and one button: Subscribe, or Unsubscribe once
 * subscribed. Without one, the address line is an email field; Subscribe
 * and Add email only proceed with a valid address. A bad address shows an
 * inline error on blur or on press, which clears as soon as it is fixed.
 * Why it matters: an invalid address must never reach the auth provider,
 * and a Subscribe made before the address is verified must still reach
 * the mailing list once it is.
 *
 * States:
 * - No address: field, Add email and Subscribe; no error yet.
 * - Invalid entry: field shows the error; nothing is sent.
 * - Link sent: "Check your email"; opt-in recorded; the list sync cannot
 *   land (no address in the token yet).
 * - Subscribed: "Your email: …", "Email Updates: On", Unsubscribe; the
 *   list has the address.
 * - Unsubscribed: "Email Updates: Off", Subscribe; the list dropped it.
 * Events: type, leave the field, press Subscribe / Add email / Unsubscribe,
 * the verified address arrives on the account, the link request fails.
 */

const SYNC_URL = 'https://sync.example/fn'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}))
jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EMAIL_SYNC_URL: 'https://sync.example/fn',
}))

const flags = FEATURE_FLAGS as { emailUpdates: boolean }
const originalEmailUpdates = flags.emailUpdates

/** Answers the sync endpoint like the backend: 400 without an address. */
const serveSync = () => {
  const received: { subscribed: boolean }[] = []
  server.use(
    http.post(SYNC_URL, async ({ request }) => {
      received.push((await request.json()) as { subscribed: boolean })
      const email = useAuthStore.getState().user?.email
      return new HttpResponse(null, { status: email ? 204 : 400 })
    }),
  )
  return received
}

const renderSettings = () =>
  render(
    <>
      <SettingsScreen />
      <EmailSubscriptionRuntime />
      <AlertHost />
    </>,
    { wrapper: queryWrapper().wrapper },
  )

beforeEach(() => {
  flags.emailUpdates = true
  useAuthStore.setState({
    user: { uid: 'observer', email: null },
    isReady: true,
  })
  useConsentStore.getState().bindChoicesTo('observer')
  jest.spyOn(authProvider, 'getToken').mockResolvedValue('id-token')
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  flags.emailUpdates = originalEmailUpdates
})

it('subscribes an account without an address once a valid one is verified, then unsubscribes', async () => {
  const synced = serveSync()
  const changeEmail = jest
    .spyOn(authProvider, 'changeEmail')
    .mockResolvedValue()
  await renderSettings()
  const field = screen.getByLabelText('Email')
  expect(screen.queryByText(/Your email/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Add email' })).toBeOnTheScreen()

  // Typing then leaving the field checks it; pressing does not proceed.
  await userEvent.type(field, 'cat@example', { skipBlur: true })
  expect(screen.queryByText('Enter a valid email address')).toBeNull()
  await userEvent.type(field, '', { skipPress: true })
  expect(screen.getByText('Enter a valid email address')).toBeOnTheScreen()
  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
  expect(changeEmail).not.toHaveBeenCalled()
  expect(useConsentStore.getState().emailOptIn).toBeNull()

  // The error clears as soon as the address is valid.
  await userEvent.type(field, '.org', { skipBlur: true })
  expect(screen.queryByText('Enter a valid email address')).toBeNull()

  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
  expect(changeEmail).toHaveBeenCalledWith('cat@example.org')
  expect(screen.getByText('Check your email')).toBeOnTheScreen()
  expect(useConsentStore.getState().emailOptIn).toBe(true)
  await waitFor(() => expect(synced).toEqual([{ subscribed: true }]))
  await pressDialogButton('OK')

  // The user follows the link: the account shows the address.
  await act(async () => {
    useAuthStore.setState({
      user: { uid: 'observer', email: 'cat@example.org' },
      isReady: true,
    })
  })
  await waitFor(() =>
    expect(synced).toEqual([{ subscribed: true }, { subscribed: true }]),
  )
  expect(authProvider.getToken).toHaveBeenLastCalledWith(true)
  expect(screen.getByText('Your email: cat@example.org')).toBeOnTheScreen()
  expect(screen.getByText('Email Updates: On')).toBeOnTheScreen()
  expect(screen.queryByLabelText('Email')).toBeNull()

  await userEvent.press(screen.getByRole('button', { name: 'Unsubscribe' }))
  expect(useConsentStore.getState().emailOptIn).toBe(false)
  await waitFor(() => expect(synced.at(-1)).toEqual({ subscribed: false }))
  expect(screen.getByText('Email Updates: Off')).toBeOnTheScreen()

  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
  expect(useConsentStore.getState().emailOptIn).toBe(true)
  await waitFor(() => expect(synced.at(-1)).toEqual({ subscribed: true }))
  expect(changeEmail).toHaveBeenCalledTimes(1)
})

it('keeps an empty or rejected address in the field with its reason', async () => {
  serveSync()
  const changeEmail = jest
    .spyOn(authProvider, 'changeEmail')
    .mockRejectedValueOnce({ code: 'auth/requires-recent-login' })
  await renderSettings()
  const field = screen.getByLabelText('Email')

  // Passing through an empty field stays quiet; an empty press does not.
  await userEvent.type(field, '')
  expect(screen.queryByText('Enter an email address.')).toBeNull()
  await userEvent.press(screen.getByRole('button', { name: 'Add email' }))
  expect(screen.getByText('Enter an email address.')).toBeOnTheScreen()

  await userEvent.type(field, 'new@example.test')
  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
  expect(changeEmail).toHaveBeenCalledWith('new@example.test')
  expect(
    screen.getByText('Updating your email requires a recent sign-in.'),
  ).toBeOnTheScreen()
  await pressDialogButton('OK')
  expect(field.props.value).toBe('new@example.test')
  expect(useConsentStore.getState().emailOptIn).toBeNull()
})

it('starts another account from an empty, quiet field', async () => {
  await renderSettings()
  await userEvent.type(screen.getByLabelText('Email'), 'bad')
  expect(screen.getByText('Enter a valid email address')).toBeOnTheScreen()

  await act(async () => {
    useAuthStore.setState({
      user: { uid: 'second-observer', email: null },
      isReady: true,
    })
  })
  expect(screen.getByLabelText('Email').props.value).toBe('')
  expect(screen.queryByText('Enter a valid email address')).toBeNull()
})
