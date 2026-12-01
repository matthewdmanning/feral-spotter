import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { http, HttpResponse } from 'msw'
import AccountScreen from '@/src/features/settings/screens/settings/AccountScreen'
import { authProvider } from '@/src/features/auth/lib'
import type { SignInMethod } from '@/src/features/auth/lib/IAuthProvider'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { usePendingSwitchStore } from '@/src/features/auth/hooks/useProviderSwitch'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { server } from '@/src/test-utils/mswServer'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: A provider account switches to email sign-in (#400)
 * Someone signed in with Google opens Settings and taps "Switch to Email
 * Sign-In". The app first checks the account has a verified email, explains
 * the provider will be disconnected, and asks for a password for their email.
 * Only after that password exists does the server disconnect the provider. Why it matters: a switch
 * that disconnects first, or half-finishes, locks the person out.
 *
 * States:
 * - Provider card: "Signed in with Google" and the switch action (only when
 *   the server endpoint is set; otherwise only the status).
 * - Gate: an alert says the email is missing; an unverified email gets
 *   "Verify your email first" with Send Verification Email. Nothing changes.
 * - Explain: "Switch to email sign-in?" with Set a Password and Cancel.
 * - Password form: password and confirmation; Cancel.
 * - Working: spinner, cannot be dismissed.
 * - Finish: "Finish switch?" when the password was added but the unlink did
 *   not go through (remembered across a relaunch).
 * - Done: "You now sign in with email"; card shows email and Reset Password.
 * - Failed: an alert naming what happened; the provider stays connected.
 * Events: tap the action, send verification, type, Cancel, provider sheet
 * dismissed, relaunch, sign-in too old, each server refusal.
 * The screen flow uses Jest's dev Auth stub; the client adapter's provider
 * link and refresh contract is tested in firebaseAuthProvider.switch.test.ts.
 * The unlinkProvider server is answered by MSW.
 */

let mockUnlinkUrl: string | undefined
jest.mock('@/src/shared/config/constants', () => {
  const actual = jest.requireActual('@/src/shared/config/constants')
  return Object.defineProperties(
    { ...actual },
    {
      DELETE_ACCOUNT_URL: {
        get: () => 'https://functions.example.com/deleteAccount',
        enumerable: true,
      },
      UNLINK_PROVIDER_URL: { get: () => mockUnlinkUrl, enumerable: true },
    },
  )
})

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const UNLINK_URL = 'https://functions.example.com/unlinkProvider'
const UID = 'dev-stub-uid'
const dialog = () => useUIStore.getState().dialog
let methods: SignInMethod[]
let primary: SignInMethod
let serverMethods: SignInMethod[]
let serverPrimary: SignInMethod
let verified: boolean
const reauthenticate = jest.fn()
const linkPassword = jest.fn()
const sendEmailVerification = jest.fn()
const refreshUser = jest.fn()
/** Each unlink request: its body and whether email sign-in already existed. */
let unlinkRequests: { body: unknown; hadPassword: boolean }[]

const renderSettings = () =>
  render(<AccountScreen />, { wrapper: queryWrapper().wrapper })

/** The server's side of a successful unlink: only email is left. */
const serverUnlinks = () => {
  serverMethods = ['password']
  serverPrimary = 'password'
  return HttpResponse.json({ result: { unlinked: true } })
}

/** The server's own refusal, as the callable protocol sends it. */
const refusal = (message: string) => () =>
  HttpResponse.json({ error: { message } }, { status: 400 })

/** Each unlink failure the app tells apart, as the server or network sends it. */
const UNLINK_FAILURES: Record<string, () => Response> = {
  'no-fallback': refusal('no-fallback'),
  'email-not-verified': refusal('email-not-verified'),
  'requires-recent-login': refusal('requires-recent-login'),
  UNLINK_REFUSED: () =>
    HttpResponse.json(
      { error: { message: 'PERMISSION_DENIED' } },
      { status: 403 },
    ),
  UNLINK_UNCONFIRMED: () => HttpResponse.error(),
}

/** Server answers for the unlink callable, in order; the last one repeats. */
function answerUnlink(...replies: (() => Response | Promise<Response>)[]) {
  server.use(
    http.post(UNLINK_URL, async ({ request }) => {
      unlinkRequests.push({
        body: await request.json(),
        hadPassword: serverMethods.includes('password'),
      })
      return replies[Math.min(unlinkRequests.length, replies.length) - 1]()
    }),
  )
}

/** Reloads the server account into the client-visible auth state. */
const refreshClientAuthState = async () => {
  methods = [...serverMethods]
  primary = serverPrimary
}

beforeEach(async () => {
  mockUnlinkUrl = UNLINK_URL
  unlinkRequests = []
  answerUnlink(serverUnlinks)
  methods = ['google']
  primary = 'google'
  serverMethods = ['google']
  serverPrimary = 'google'
  verified = true
  reauthenticate.mockReset().mockResolvedValue(undefined)
  linkPassword.mockReset().mockImplementation(async () => {
    methods = ['google', 'password']
    serverMethods = ['google', 'password']
  })
  sendEmailVerification.mockReset().mockResolvedValue(undefined)
  refreshUser.mockReset().mockImplementation(refreshClientAuthState)
  await authProvider.signInWithEmail('jane@example.com', 'secret')
  jest.spyOn(authProvider, 'signInMethod').mockImplementation(() => primary)
  jest.spyOn(authProvider, 'signInMethods').mockImplementation(() => methods)
  jest.spyOn(authProvider, 'emailVerified').mockImplementation(() => verified)
  jest.spyOn(authProvider, 'reauthenticate').mockImplementation(reauthenticate)
  jest.spyOn(authProvider, 'linkPassword').mockImplementation(linkPassword)
  jest
    .spyOn(authProvider, 'sendEmailVerification')
    .mockImplementation(sendEmailVerification)
  jest.spyOn(authProvider, 'refreshUser').mockImplementation(refreshUser)
})

afterEach(() => authProvider.signOut())

const tapSwitch = () =>
  userEvent.press(
    screen.getByRole('button', { name: 'Switch to Email Sign-In' }),
  )
const tap = (name: string) =>
  userEvent.press(screen.getByRole('button', { name }))
// The card's own action and the dialog's button share a label; the dialog is last.
const tapFinish = () =>
  userEvent.press(
    screen.getAllByRole('button', { name: 'Finish Switch' }).at(-1)!,
  )

const fillPassword = async (password: string, confirm = password) => {
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.type(screen.getByLabelText('Confirm password'), confirm)
}

describe('the card', () => {
  it('offers the switch and no delete hint when the server endpoint is set', async () => {
    await renderSettings()
    expect(screen.getByText('Signed in with Google')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Switch to Email Sign-In' }),
    ).toBeOnTheScreen()
  })

  it('shows only the provider status when the endpoint is not set', async () => {
    mockUnlinkUrl = undefined
    await renderSettings()
    expect(
      screen.queryByRole('button', { name: 'Switch to Email Sign-In' }),
    ).toBeNull()
    expect(screen.getByText('Signed in with Google')).toBeOnTheScreen()
  })

  it('a password account is offered no switch', async () => {
    methods = ['password']
    primary = 'password'
    await renderSettings()
    expect(screen.queryByRole('button', { name: /Switch/ })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Reset Password' }),
    ).toBeOnTheScreen()
  })
})

describe('the gates', () => {
  it('an account with no email is told so and nothing opens', async () => {
    useAuthStore.setState({ user: { uid: UID, email: null } })
    await renderSettings()
    await tapSwitch()
    expect(dialog()?.title).toBe('Email needed')
    expect(screen.queryByText('Switch to email sign-in?')).toBeNull()
    expect(reauthenticate).not.toHaveBeenCalled()
  })

  it('an unverified email is offered the verification email, and nothing else changes', async () => {
    verified = false
    await renderSettings()
    await tapSwitch()
    await waitFor(() =>
      expect(screen.getByText('Verify your email first')).toBeOnTheScreen(),
    )
    // The account is re-read first: the link may have been followed since.
    expect(refreshUser).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Switch to email sign-in?')).toBeNull()

    await tap('Send Verification Email')
    await waitFor(() => expect(dialog()?.title).toBe('Check your email'))
    expect(sendEmailVerification).toHaveBeenCalledTimes(1)
    expect(reauthenticate).not.toHaveBeenCalled()
    expect(linkPassword).not.toHaveBeenCalled()
  })

  it('a verification followed since opening goes straight to the switch', async () => {
    verified = false
    refreshUser.mockImplementation(async () => {
      verified = true
    })
    await renderSettings()
    await tapSwitch()
    await waitFor(() =>
      expect(screen.getByText('Switch to email sign-in?')).toBeOnTheScreen(),
    )
    expect(sendEmailVerification).not.toHaveBeenCalled()
  })

  it('a verification email that cannot be sent says so', async () => {
    verified = false
    sendEmailVerification.mockRejectedValue(new Error('net'))
    await renderSettings()
    await tapSwitch()
    await waitFor(() =>
      expect(screen.getByText('Verify your email first')).toBeOnTheScreen(),
    )
    await tap('Send Verification Email')
    await waitFor(() =>
      expect(dialog()?.title).toBe('Could not send the verification email'),
    )
  })
})

describe('the password path', () => {
  it('re-authenticates, adds the password, then disconnects the provider', async () => {
    await renderSettings()
    await tapSwitch()
    expect(screen.getByText(/Google will be disconnected/)).toBeOnTheScreen()
    await tap('Set a Password')
    await fillPassword('hunter22')
    await tap('Switch to Email')

    await waitFor(() =>
      expect(dialog()?.title).toBe('You now sign in with email'),
    )
    expect(reauthenticate).toHaveBeenCalledTimes(1)
    expect(linkPassword).toHaveBeenCalledWith('hunter22')
    // The password was added before the provider was disconnected.
    expect(unlinkRequests).toEqual([
      { body: { data: { providerId: 'google' } }, hadPassword: true },
    ])
    expect(usePendingSwitchStore.getState().providerByUid).toEqual({})
    // The account was re-read once: the card shows what the server holds.
    expect(refreshUser).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Signed in with email')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Reset Password' }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Set a password')).toBeNull()
  })

  it('a short or mismatched password sends nothing', async () => {
    await renderSettings()
    await tapSwitch()
    await tap('Set a Password')
    await fillPassword('abc')
    await tap('Switch to Email')
    expect(dialog()?.title).toBe('Weak password')

    await userEvent.type(screen.getByLabelText('Password'), 'defgh')
    await tap('Switch to Email')
    expect(dialog()?.title).toBe('Passwords do not match')
    expect(reauthenticate).not.toHaveBeenCalled()
    expect(unlinkRequests).toEqual([])
  })

  it('dismissing the provider sheet changes nothing', async () => {
    reauthenticate.mockRejectedValue(new Error('SIGN_IN_CANCELLED'))
    await renderSettings()
    await tapSwitch()
    await tap('Set a Password')
    await fillPassword('hunter22')
    await tap('Switch to Email')

    await waitFor(() =>
      expect(screen.getByText('Set a password')).toBeOnTheScreen(),
    )
    expect(dialog()).toBeNull()
    expect(linkPassword).not.toHaveBeenCalled()
    expect(unlinkRequests).toEqual([])
  })

  it('a server refusal after the password was added keeps the provider and says the password stays', async () => {
    answerUnlink(UNLINK_FAILURES.UNLINK_REFUSED)
    await renderSettings()
    await tapSwitch()
    await tap('Set a Password')
    await fillPassword('hunter22')
    await tap('Switch to Email')

    await waitFor(() => expect(dialog()?.title).toBe('Could not switch'))
    expect(dialog()?.message).toMatch(/Google stays connected/)
    expect(dialog()?.message).toMatch(/password was added/)
    // The account now has two methods; Finish Switch resumes.
    expect(usePendingSwitchStore.getState().providerByUid[UID]).toBe('google')
    await pressDialogButton('OK')
    expect(
      screen.getByRole('button', { name: 'Finish Switch' }),
    ).toBeOnTheScreen()
  })
})

describe('resuming', () => {
  it('a relaunch resumes at Finish switch, and a stale sign-in is renewed once', async () => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
    answerUnlink(refusal('requires-recent-login'), serverUnlinks)
    await renderSettings()
    expect(screen.getByText('Finish switch?')).toBeOnTheScreen()
    await tapFinish()

    await waitFor(() =>
      expect(dialog()?.title).toBe('You now sign in with email'),
    )
    expect(reauthenticate).toHaveBeenCalledTimes(1)
    expect(unlinkRequests).toHaveLength(2)
  })
})

describe('each server answer when finishing', () => {
  beforeEach(() => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
  })

  it.each([
    ['no-fallback', 'Could not switch', /No password is set up yet/],
    ['email-not-verified', 'Verify your email first', /not verified/],
    ['UNLINK_REFUSED', 'Could not switch', /refused/],
    ['UNLINK_UNCONFIRMED', 'Could not switch', /could not confirm/],
    ['requires-recent-login', 'Could not switch', /try again/],
  ])('%s', async (code, title, message) => {
    answerUnlink(UNLINK_FAILURES[code])
    await renderSettings()
    await tapFinish()

    await waitFor(() => expect(dialog()?.title).toBe(title))
    expect(dialog()?.message).toMatch(message)
    expect(screen.queryByText('Finish switch?')).toBeNull()
    // Only a lost answer leaves the account unknown, so only it is re-read.
    expect(refreshUser).toHaveBeenCalledTimes(
      code === 'UNLINK_UNCONFIRMED' ? 1 : 0,
    )
    expect(usePendingSwitchStore.getState().providerByUid[UID]).toBe('google')
  })
})

describe('Cancel', () => {
  it('at the explanation changes nothing', async () => {
    await renderSettings()
    await tapSwitch()
    await tap('Cancel')
    expect(screen.queryByText('Switch to email sign-in?')).toBeNull()
    expect(reauthenticate).not.toHaveBeenCalled()
    expect(unlinkRequests).toEqual([])
    expect(screen.getByText('Signed in with Google')).toBeOnTheScreen()
  })

  it('at Finish switch keeps the email method and the Finish Switch action', async () => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
    await renderSettings()
    await tap('Cancel')
    expect(screen.queryByText('Finish switch?')).toBeNull()
    expect(unlinkRequests).toEqual([])
    expect(
      screen.getByRole('button', { name: 'Finish Switch' }),
    ).toBeOnTheScreen()
  })
})

it('cannot be dismissed while working', async () => {
  let release: () => void = () => undefined
  answerUnlink(
    () =>
      new Promise<Response>((resolve) => {
        release = () => resolve(serverUnlinks())
      }),
  )
  methods = ['google', 'password']
  usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
  await renderSettings()
  await tapFinish()

  await waitFor(() =>
    expect(screen.getByText('Switching to email sign-in')).toBeOnTheScreen(),
  )
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  release()
  await waitFor(() =>
    expect(dialog()?.title).toBe('You now sign in with email'),
  )
})
