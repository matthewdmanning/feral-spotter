import SignInScreen from '@/src/features/auth/screens/sign-in/index'
import { authProvider } from '@/src/features/auth/lib'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { render, screen, userEvent } from '@testing-library/react-native'

/**
 * Sign-in's "Email Me a Sign-In Link" (#400): shown only when the build has a
 * link page, sends to the typed address, and answers the same way for every
 * address, so the screen never tells whether an account exists.
 */

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
}))

let mockLinkUrl: string | undefined
jest.mock('@/src/shared/config/constants', () =>
  Object.defineProperties(
    { ...jest.requireActual('@/src/shared/config/constants') },
    {
      EMAIL_LINK_URL: { get: () => mockLinkUrl },
      // The link domain is set in these tests; only the page varies.
      EMAIL_LINK_ENABLED: { get: () => Boolean(mockLinkUrl) },
    },
  ),
)

const BUTTON = 'Email Me a Sign-In Link'

beforeEach(() => {
  mockLinkUrl = 'https://link.example.test/emailSignIn'
})

it('hides the button when the build has no link page', async () => {
  mockLinkUrl = undefined
  await render(<SignInScreen />)
  expect(screen.queryByText(BUTTON)).toBeNull()
})

it('sends the link and names the masked address', async () => {
  const send = jest.spyOn(authProvider, 'sendSignInLink')
  await render(<SignInScreen />)

  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), ' jane@b.com ')
  await user.press(screen.getByText(BUTTON))

  expect(send).toHaveBeenCalledWith('jane@b.com')
  const dialog = useUIStore.getState().dialog
  expect(dialog?.title).toBe('Check your email')
  expect(dialog?.message).toBe('We sent a sign-in link to j***@b.com.')
})

it('does not send for an address that is not an email', async () => {
  const send = jest.spyOn(authProvider, 'sendSignInLink')
  await render(<SignInScreen />)

  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'jane')
  await user.press(screen.getByText(BUTTON))

  expect(send).not.toHaveBeenCalled()
  expect(useUIStore.getState().dialog?.message).toBe(
    'Enter a valid email address',
  )
})

it('reports a send that fails without a Check your email message', async () => {
  jest
    .spyOn(authProvider, 'sendSignInLink')
    .mockRejectedValueOnce(new Error('EMAIL_LINK_NOT_CONFIGURED'))
  jest.spyOn(console, 'error').mockImplementation(() => {})
  await render(<SignInScreen />)

  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'jane@b.com')
  await user.press(screen.getByText(BUTTON))

  expect(useUIStore.getState().dialog?.title).toBe(
    'Could not send the sign-in link',
  )
})
