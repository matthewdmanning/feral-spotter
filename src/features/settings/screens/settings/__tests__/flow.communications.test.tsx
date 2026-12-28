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
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { AlertHost } from '@/src/shared/ui/organisms/AlertHost'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { server } from '@/src/test-utils/mswServer'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: Communications card in Settings
 * A signed-in user manages Email Updates from Settings. With an address on
 * the account they see it, then an "Email Updates" switch that applies at
 * once. Without one, an email field takes the
 * address's place with one action: Subscribe while Email Updates are
 * offered, else Add Email. It only proceeds with a valid address. A bad
 * address shows an inline error on blur or on press, which clears as soon
 * as it is fixed. Once a link is sent, the card names the address it went
 * to instead of showing an empty field.
 * Why it matters: an invalid address must never reach the auth provider,
 * a Subscribe made before the address is verified must still reach the
 * mailing list once it is, and the user must see that a link is on its way.
 *
 * States:
 * - No address: field and Subscribe (Add Email with the flag off); no error.
 * - Invalid entry: field shows the error; nothing is sent.
 * - Link sent: "Verification sent to …" and "Use a Different Email"; opt-in
 *   recorded and owed; nothing is sent (no address in the token yet).
 * - Subscribed: the address, the "Email Updates" switch on; list has it.
 * - Unsubscribed: the address, the switch off; list dropped it.
 * Events: type, leave the field, press Subscribe / Add Email, flip the switch,
 * Use a Different Email, the verified address arrives on the account, the
 * link request fails, another account signs in, the app restarts before
 * the address is verified.
 */

const SYNC_URL = 'https://sync.example/fn'
const INVALID = 'Enter a valid email address.'

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)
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
      <AccountScreen />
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
  // Handled failures are logged on purpose; any other error fails the test.
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

/** Sources the flow logs when a sync or an email change fails, as designed. */
const EXPECTED_ERRORS = [
  '[email] subscription sync failed:',
  '[settings] change email failed:',
]

afterEach(() => {
  flags.emailUpdates = originalEmailUpdates
  const sources = jest
    .mocked(console.error)
    .mock.calls.map(([source]) => source)
  expect(sources.filter((s) => !EXPECTED_ERRORS.includes(s))).toEqual([])
})

itSlow(
  'subscribes an account without an address once a valid one is verified, then unsubscribes',
  async () => {
    const synced = serveSync()
    const changeEmail = jest
      .spyOn(authProvider, 'changeEmail')
      .mockResolvedValue()
    await renderSettings()
    const field = screen.getByLabelText('Email')
    expect(screen.queryByRole('button', { name: 'Add Email' })).toBeNull()

    // Typing then leaving the field checks it; pressing does not proceed.
    await userEvent.type(field, 'cat@example', { skipBlur: true })
    expect(screen.queryByText(INVALID)).toBeNull()
    await userEvent.type(field, '', { skipPress: true })
    expect(screen.getByText(INVALID)).toBeOnTheScreen()
    await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
    expect(changeEmail).not.toHaveBeenCalled()
    expect(useConsentStore.getState().emailOptIn).toBeNull()

    // The error clears as soon as the address is valid.
    await userEvent.type(field, '.org', { skipBlur: true })
    expect(screen.queryByText(INVALID)).toBeNull()

    await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
    expect(changeEmail).toHaveBeenCalledWith('cat@example.org')
    expect(screen.getByText('Check your email')).toBeOnTheScreen()
    expect(useConsentStore.getState().emailOptIn).toBe(true)
    // No address yet: nothing is sent, and the choice stays owed.
    expect(synced).toEqual([])
    expect(useConsentStore.getState().emailSyncOwed).toBe(true)
    await pressDialogButton('OK')
    expect(
      screen.getByText('Verification sent to cat@example.org'),
    ).toBeOnTheScreen()
    expect(screen.queryByLabelText('Email')).toBeNull()

    // The user follows the link: the account shows the address.
    await act(async () => {
      useAuthStore.setState({
        user: { uid: 'observer', email: 'cat@example.org' },
        isReady: true,
      })
    })
    await waitFor(() => expect(synced).toEqual([{ subscribed: true }]))
    expect(authProvider.getToken).toHaveBeenLastCalledWith(true)
    expect(screen.getByText('cat@example.org')).toBeOnTheScreen()
    const updates = () => screen.getByRole('switch', { name: 'Email Updates' })
    expect(updates()).toBeChecked()

    await userEvent.press(updates())
    expect(useConsentStore.getState().emailOptIn).toBe(false)
    expect(updates()).not.toBeChecked()
    await waitFor(() => expect(synced.at(-1)).toEqual({ subscribed: false }))

    await userEvent.press(updates())
    expect(useConsentStore.getState().emailOptIn).toBe(true)
    await waitFor(() => expect(synced.at(-1)).toEqual({ subscribed: true }))
    expect(changeEmail).toHaveBeenCalledTimes(1)
  },
)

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
  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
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

it('adds an address without Email Updates, can retype it, and resets per account', async () => {
  flags.emailUpdates = false
  const changeEmail = jest
    .spyOn(authProvider, 'changeEmail')
    .mockResolvedValue()
  await renderSettings()
  expect(screen.queryByRole('button', { name: 'Subscribe' })).toBeNull()

  await userEvent.type(screen.getByLabelText('Email'), 'typo@example.tset')
  await userEvent.press(screen.getByRole('button', { name: 'Add Email' }))
  expect(changeEmail).toHaveBeenCalledWith('typo@example.tset')
  await pressDialogButton('OK')
  expect(useConsentStore.getState().emailOptIn).toBeNull()
  await userEvent.press(
    screen.getByRole('button', { name: 'Use a Different Email' }),
  )
  await userEvent.type(screen.getByLabelText('Email'), 'bad')
  expect(screen.getByText(INVALID)).toBeOnTheScreen()

  await act(async () => {
    useAuthStore.setState({
      user: { uid: 'second-observer', email: null },
      isReady: true,
    })
  })
  expect(screen.getByLabelText('Email').props.value).toBe('')
  expect(screen.queryByText(INVALID)).toBeNull()
})

it('still subscribes when the app restarts between Subscribe and verification', async () => {
  const synced = serveSync()
  jest.spyOn(authProvider, 'changeEmail').mockResolvedValue()
  const first = await renderSettings()
  await userEvent.type(screen.getByLabelText('Email'), 'cat@example.org')
  await userEvent.press(screen.getByRole('button', { name: 'Subscribe' }))
  await pressDialogButton('OK')
  expect(synced).toEqual([])
  expect(useConsentStore.getState().emailSyncOwed).toBe(true)

  // The app is killed; the user follows the link; the app starts again
  // with the address already on the account.
  await first.unmount()
  useAuthStore.setState({
    user: { uid: 'observer', email: 'cat@example.org' },
    isReady: true,
  })
  await renderSettings()

  await waitFor(() => expect(synced).toEqual([{ subscribed: true }]))
  await waitFor(() =>
    expect(useConsentStore.getState().emailSyncOwed).toBe(false),
  )
  expect(screen.getByRole('switch', { name: 'Email Updates' })).toBeChecked()
})
