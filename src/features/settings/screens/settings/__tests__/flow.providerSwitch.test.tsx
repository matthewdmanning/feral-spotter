import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import SettingsScreen from '@/src/features/settings/screens/settings'
import { authProvider } from '@/src/features/auth/lib'
import type { SignInMethod } from '@/src/features/auth/lib/IAuthProvider'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { usePendingSwitchStore } from '@/src/features/auth/hooks/useProviderSwitch'
import { unlinkProviderOnServer } from '@/src/features/auth/lib/unlinkProvider'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: A provider account switches to email sign-in (#400)
 * Someone signed in with Google opens Settings and taps "Switch to Email
 * Sign-In". The app first checks the account has a verified email, explains
 * the provider will be disconnected, and asks how they will sign in with email:
 * a password, or a sign-in link mailed to them. Only after that email method
 * exists does the server disconnect the provider. Why it matters: a switch
 * that disconnects first, or half-finishes, locks the person out.
 *
 * States:
 * - Provider card: "Signed in with Google" and the switch action (only when
 *   the server endpoint is set; otherwise the delete-account hint).
 * - Gate: an alert says the email is missing or unverified; nothing changes.
 * - Explain: "Switch to email sign-in?" with the link (if configured) and
 *   password choices and Cancel.
 * - Password form: password and confirmation; Cancel.
 * - Working: spinner, cannot be dismissed.
 * - Link sent: "Check your email" naming the masked address; the switch is
 *   remembered for this account.
 * - Finish: "Finish switch?" once the account has a password method.
 * - Done: "You now sign in with email"; card shows email and Reset Password.
 * - Failed: an alert naming what happened; the provider stays connected.
 * Events: tap the action, pick a way, type, Cancel, provider sheet dismissed,
 * the link returns, sign-in too old, each server refusal.
 */

let mockUnlinkUrl: string | undefined
let mockLinkUrl: string | undefined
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
      EMAIL_LINK_URL: { get: () => mockLinkUrl, enumerable: true },
      EMAIL_LINK_ENABLED: { get: () => Boolean(mockLinkUrl), enumerable: true },
    },
  )
})

jest.mock('@/src/features/auth/lib/unlinkProvider', () => ({
  unlinkProviderOnServer: jest.fn(),
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const UID = 'dev-stub-uid'
const dialog = () => useUIStore.getState().dialog
let methods: SignInMethod[]
let primary: SignInMethod
let verified: boolean
const reauthenticate = jest.fn()
const linkPassword = jest.fn()
const sendSignInLink = jest.fn()
const refreshUser = jest.fn()
const unlink = jest.mocked(unlinkProviderOnServer)

const renderSettings = () =>
  render(<SettingsScreen />, { wrapper: queryWrapper().wrapper })

/** The server's side of a successful unlink: only email is left. */
const serverUnlinks = async () => {
  methods = ['password']
  primary = 'password'
}

beforeEach(async () => {
  mockUnlinkUrl = 'https://functions.example.com/unlinkProvider'
  mockLinkUrl = 'https://functions.example.com/emailLink'
  methods = ['google']
  primary = 'google'
  verified = true
  reauthenticate.mockReset().mockResolvedValue(undefined)
  linkPassword.mockReset().mockImplementation(async () => {
    methods = ['google', 'password']
  })
  sendSignInLink.mockReset().mockResolvedValue(undefined)
  refreshUser.mockReset().mockResolvedValue(undefined)
  unlink.mockReset().mockImplementation(serverUnlinks)
  await authProvider.signInWithEmail('jane@example.com', 'secret')
  jest.spyOn(authProvider, 'signInMethod').mockImplementation(() => primary)
  jest.spyOn(authProvider, 'signInMethods').mockImplementation(() => methods)
  jest.spyOn(authProvider, 'emailVerified').mockImplementation(() => verified)
  jest.spyOn(authProvider, 'reauthenticate').mockImplementation(reauthenticate)
  jest.spyOn(authProvider, 'linkPassword').mockImplementation(linkPassword)
  jest.spyOn(authProvider, 'sendSignInLink').mockImplementation(sendSignInLink)
  jest.spyOn(authProvider, 'refreshUser').mockImplementation(refreshUser)
})

afterEach(() => {
  jest.restoreAllMocks()
  return authProvider.signOut()
})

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
    expect(screen.queryByText(/delete your account/)).toBeNull()
  })

  it('shows no switch, only the delete hint, when the endpoint is not set', async () => {
    mockUnlinkUrl = undefined
    await renderSettings()
    expect(
      screen.queryByRole('button', { name: 'Switch to Email Sign-In' }),
    ).toBeNull()
    expect(
      screen.getByText('To disconnect Google, delete your account.'),
    ).toBeOnTheScreen()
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

  it('an unverified email is told to verify first and nothing changes', async () => {
    verified = false
    await renderSettings()
    await tapSwitch()
    expect(dialog()?.title).toBe('Verify your email first')
    expect(dialog()?.message).toMatch(/Apple private relay/)
    expect(screen.queryByText('Switch to email sign-in?')).toBeNull()
    expect(reauthenticate).not.toHaveBeenCalled()
    expect(linkPassword).not.toHaveBeenCalled()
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
    expect(unlink).toHaveBeenCalledWith('google')
    // The password was added before the provider was disconnected.
    expect(linkPassword.mock.invocationCallOrder[0]).toBeLessThan(
      unlink.mock.invocationCallOrder[0],
    )
    expect(usePendingSwitchStore.getState().providerByUid).toEqual({})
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
    expect(unlink).not.toHaveBeenCalled()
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
    expect(unlink).not.toHaveBeenCalled()
  })

  it('a server refusal after the password was added keeps the provider and says the password stays', async () => {
    unlink.mockRejectedValue(new Error('UNLINK_REFUSED'))
    await renderSettings()
    await tapSwitch()
    await tap('Set a Password')
    await fillPassword('hunter22')
    await tap('Switch to Email')

    await waitFor(() => expect(dialog()?.title).toBe('Could not switch'))
    expect(dialog()?.message).toMatch(/Google stays connected/)
    expect(dialog()?.message).toMatch(/email sign-in was added/)
    // The account now has two methods; Finish Switch resumes.
    expect(usePendingSwitchStore.getState().providerByUid[UID]).toBe('google')
    await pressDialogButton('OK')
    expect(
      screen.getByRole('button', { name: 'Finish Switch' }),
    ).toBeOnTheScreen()
  })
})

describe('the link path', () => {
  it('sends the link, remembers the switch, then finishes when the link returns', async () => {
    await renderSettings()
    await tapSwitch()
    await tap('Email Me a Sign-In Link')

    await waitFor(() => expect(dialog()?.title).toBe('Check your email'))
    expect(dialog()?.message).toMatch(/d\*\*\*@feralspotter\.local/)
    expect(reauthenticate).toHaveBeenCalledTimes(1)
    expect(sendSignInLink).toHaveBeenCalledTimes(1)
    expect(unlink).not.toHaveBeenCalled()
    expect(usePendingSwitchStore.getState().providerByUid[UID]).toBe('google')
    expect(screen.queryByText('Finish switch?')).toBeNull()

    // The link is followed: the account now has a password method too.
    await pressDialogButton('OK')
    methods = ['google', 'password']
    useAuthStore.setState({
      user: { uid: UID, email: 'dev@feralspotter.local' },
    })
    await waitFor(() =>
      expect(screen.getByText('Finish switch?')).toBeOnTheScreen(),
    )
    await tapFinish()

    await waitFor(() =>
      expect(dialog()?.title).toBe('You now sign in with email'),
    )
    expect(unlink).toHaveBeenCalledWith('google')
    expect(usePendingSwitchStore.getState().providerByUid).toEqual({})
  })

  it('a relaunch resumes at Finish switch, and a stale sign-in is renewed once', async () => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
    unlink
      .mockRejectedValueOnce(new Error('requires-recent-login'))
      .mockImplementationOnce(serverUnlinks)
    await renderSettings()
    expect(screen.getByText('Finish switch?')).toBeOnTheScreen()
    await tapFinish()

    await waitFor(() =>
      expect(dialog()?.title).toBe('You now sign in with email'),
    )
    expect(reauthenticate).toHaveBeenCalledTimes(1)
    expect(unlink).toHaveBeenCalledTimes(2)
  })

  it('hides the link choice when sign-in links are not configured', async () => {
    mockLinkUrl = undefined
    await renderSettings()
    await tapSwitch()
    expect(
      screen.queryByRole('button', { name: 'Email Me a Sign-In Link' }),
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Set a Password' }),
    ).toBeOnTheScreen()
  })

  it('a link that cannot be sent says so and stays on the choice', async () => {
    sendSignInLink.mockRejectedValue(new Error('EMAIL_LINK_NOT_CONFIGURED'))
    await renderSettings()
    await tapSwitch()
    await tap('Email Me a Sign-In Link')
    await waitFor(() => expect(dialog()?.title).toBe('Could not switch'))
    expect(dialog()?.message).toMatch(/Set a password instead/)
    expect(usePendingSwitchStore.getState().providerByUid).toEqual({})
  })
})

describe('each server answer when finishing', () => {
  beforeEach(() => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
  })

  it.each([
    ['no-fallback', 'Could not switch', /Google stays connected/],
    ['email-not-verified', 'Verify your email first', /not verified/],
    ['UNLINK_REFUSED', 'Could not switch', /refused/],
    ['UNLINK_UNCONFIRMED', 'Could not switch', /could not confirm/],
    ['requires-recent-login', 'Could not switch', /try again/],
  ])('%s', async (code, title, message) => {
    unlink.mockRejectedValue(new Error(code))
    await renderSettings()
    await tapFinish()

    await waitFor(() => expect(dialog()?.title).toBe(title))
    expect(dialog()?.message).toMatch(message)
    expect(screen.queryByText('Finish switch?')).toBeNull()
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
    expect(unlink).not.toHaveBeenCalled()
    expect(screen.getByText('Signed in with Google')).toBeOnTheScreen()
  })

  it('at Finish switch keeps the email method and the Finish Switch action', async () => {
    methods = ['google', 'password']
    usePendingSwitchStore.setState({ providerByUid: { [UID]: 'google' } })
    await renderSettings()
    await tap('Cancel')
    expect(screen.queryByText('Finish switch?')).toBeNull()
    expect(unlink).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Finish Switch' }),
    ).toBeOnTheScreen()
  })
})

it('cannot be dismissed while working', async () => {
  let release: () => void = () => undefined
  unlink.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        release = () => {
          void serverUnlinks().then(resolve)
        }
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
