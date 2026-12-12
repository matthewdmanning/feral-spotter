import { useUIStore } from '@/src/shared/hooks/useUIStore'
import {
  userEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { router } from 'expo-router'

import React from 'react'
import SignInScreen from '@/src/features/auth/screens/sign-in/index'
import { nextConsentRoute } from '@/src/shared/consent/consentFlow'

/**
 * Flow: signing in or opening Registration
 * A signed-out user submits email credentials or chooses Google, then reaches
 * the next Consent step; missing credentials stop before authentication.
 *
 * States:
 * - Sign-in form: credentials are empty or ready to submit.
 * - Consent step: successful sign-in routes to the next unanswered step.
 * - Registration: user follows the create-account link.
 * Events: type credentials, submit, continue with Google, open Registration.
 */

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
    canDismiss: () => false,
    dismissAll: jest.fn(),
  },
}))

const mockSignInWithEmail = jest.fn()
const mockSignInWithProvider = jest.fn()
jest.mock('@/src/features/auth/lib/useAuth', () => ({
  useAuth: () => ({
    signInWithEmail: mockSignInWithEmail,
    signInWithProvider: mockSignInWithProvider,
  }),
}))

describe('SignInScreen', () => {
  it('signs in with email/password and navigates on success', async () => {
    mockSignInWithEmail.mockResolvedValueOnce({ uid: '123', email: 'a@b.com' })

    await render(<SignInScreen />)
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.press(screen.getByLabelText('Sign in'))

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(nextConsentRoute()),
    )
    expect(mockSignInWithEmail).toHaveBeenCalledWith('a@b.com', 'secret')
  })

  it('blocks email sign-in and warns when fields are empty', async () => {
    await render(<SignInScreen />)
    await userEvent.press(screen.getByLabelText('Sign in'))

    expect(mockSignInWithEmail).not.toHaveBeenCalled()
    expect(useUIStore.getState().dialog?.title).toBe('Missing details')
  })

  it('signs in with a federated provider and navigates on success', async () => {
    mockSignInWithProvider.mockResolvedValueOnce({
      uid: '123',
      email: 'a@b.com',
    })

    await render(<SignInScreen />)
    await userEvent.press(screen.getByLabelText('Continue with Google'))

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(nextConsentRoute()),
    )
    expect(mockSignInWithProvider).toHaveBeenCalledWith('google')
  })

  it('navigates to registration from the create-account link', async () => {
    await render(<SignInScreen />)
    await userEvent.press(screen.getByText('Create one'))
    expect(router.push).toHaveBeenCalledWith('/register')
  })
})
