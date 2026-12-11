import {
  getAuth,
  EmailAuthProvider,
  linkWithCredential,
  reload,
  sendEmailVerification,
  updateProfile,
} from '@react-native-firebase/auth'
import { createFirebaseAuthProvider } from '@/src/features/auth/lib/firebaseAuthProvider'

/**
 * #400, the provider half of "switch to email sign-in". Catches: a password
 * added for an address the account does not own, or before it is verified;
 * a verification email sent to the wrong account or sent again once
 * verified; a link or unlink the screens never see because Firebase fires no
 * auth event for it.
 */

const googleUser = (extra: object = {}) => ({
  uid: 'u1',
  email: 'cat@example.com',
  displayName: 'Cat',
  emailVerified: true,
  providerData: [{ providerId: 'google.com' }],
  ...extra,
})

function providerFor(user: object | null) {
  jest.mocked(getAuth).mockReturnValueOnce({ currentUser: user } as never)
  return createFirebaseAuthProvider()
}

describe('signInMethods and emailVerified', () => {
  it('lists each linked method once, with the email provider as password', () => {
    const provider = providerFor(
      googleUser({
        providerData: [
          { providerId: 'google.com' },
          { providerId: 'password' },
          { providerId: 'password' },
          { providerId: 'phone' },
        ],
      }),
    )
    expect(provider.signInMethods()).toEqual(['google', 'password'])
  })

  it('fails closed for signed-out or unverified accounts', () => {
    const signedOut = providerFor(null)
    expect(signedOut.signInMethods()).toEqual([])
    expect(signedOut.emailVerified()).toBe(false)
    expect(
      providerFor(googleUser({ emailVerified: false })).emailVerified(),
    ).toBe(false)
    expect(providerFor(googleUser()).emailVerified()).toBe(true)
  })
})

describe('refreshUser', () => {
  it('reloads the account and re-publishes it to listeners', async () => {
    const user = googleUser()
    const provider = providerFor(user)
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)

    await provider.refreshUser()

    expect(reload).toHaveBeenCalledWith(user)
    expect(reported).toHaveBeenLastCalledWith({
      uid: 'u1',
      email: 'cat@example.com',
      displayName: 'Cat',
    })
  })

  it('re-publishes the account even when the reload fails offline', async () => {
    jest.mocked(reload).mockRejectedValueOnce(new Error('offline'))
    const provider = providerFor(googleUser())
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)

    await expect(provider.refreshUser()).resolves.toBeUndefined()
    expect(reported).toHaveBeenLastCalledWith(
      expect.objectContaining({ uid: 'u1' }),
    )
  })

  it('does not reload or re-publish when the account signed out before refresh', async () => {
    const provider = providerFor(null)
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)
    const reportsBeforeRefresh = reported.mock.calls.length

    await provider.refreshUser()

    expect(reload).not.toHaveBeenCalled()
    expect(reported).toHaveBeenCalledTimes(reportsBeforeRefresh)
  })
})

describe('setDisplayName', () => {
  it('names the account and re-publishes it, since a profile update fires no auth event', async () => {
    const user = googleUser({ displayName: null })
    const provider = providerFor(user)
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)

    await provider.setDisplayName('Pat')

    expect(updateProfile).toHaveBeenCalledWith(user, { displayName: 'Pat' })
    expect(reported).toHaveBeenLastCalledWith(
      expect.objectContaining({ uid: 'u1', displayName: 'Pat' }),
    )
  })

  it('rejects NOT_SIGNED_IN when signed out', async () => {
    await expect(providerFor(null).setDisplayName('Pat')).rejects.toThrow(
      /^NOT_SIGNED_IN$/,
    )
  })
})

describe('linkPassword', () => {
  it('links a password for the account own email, then re-publishes it', async () => {
    const user = googleUser()
    const credential = { providerId: 'password' }
    jest
      .mocked(EmailAuthProvider.credential)
      .mockReturnValueOnce(credential as never)
    const provider = providerFor(user)

    await provider.linkPassword('correct-horse')

    expect(EmailAuthProvider.credential).toHaveBeenCalledWith(
      'cat@example.com',
      'correct-horse',
    )
    expect(linkWithCredential).toHaveBeenCalledWith(user, credential)
    expect(reload).toHaveBeenCalledWith(user)
  })

  it('publishes the client account after Firebase links the password provider', async () => {
    const user = googleUser()
    const provider = providerFor(user)
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)
    jest.mocked(linkWithCredential).mockImplementationOnce(async () => {
      user.providerData.push({ providerId: 'password' })
      return {} as never
    })

    await provider.linkPassword('correct-horse')

    expect(provider.signInMethods()).toEqual(['google', 'password'])
    expect(reload).toHaveBeenCalledWith(user)
    expect(reported).toHaveBeenLastCalledWith({
      uid: 'u1',
      email: 'cat@example.com',
      displayName: 'Cat',
    })
  })

  it.each([
    ['NOT_SIGNED_IN', null],
    ['NO_EMAIL', googleUser({ email: null })],
    ['EMAIL_NOT_VERIFIED', googleUser({ emailVerified: false })],
  ])('rejects %s and links nothing', async (message, user) => {
    await expect(providerFor(user).linkPassword('pw')).rejects.toThrow(
      new RegExp(`^${message}$`),
    )
    expect(linkWithCredential).not.toHaveBeenCalled()
  })

  it('lets a Firebase refusal through and does not re-publish', async () => {
    jest.mocked(linkWithCredential).mockRejectedValueOnce(
      Object.assign(new Error('recent'), {
        code: 'auth/requires-recent-login',
      }),
    )
    await expect(providerFor(googleUser()).linkPassword('pw')).rejects.toThrow(
      'recent',
    )
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('sendEmailVerification', () => {
  it('sends Firebase’s verification email to the signed-in account', async () => {
    const user = googleUser({ emailVerified: false })
    await providerFor(user).sendEmailVerification()
    expect(sendEmailVerification).toHaveBeenCalledWith(user)
  })

  it('sends nothing for an account already verified', async () => {
    await providerFor(googleUser()).sendEmailVerification()
    expect(sendEmailVerification).not.toHaveBeenCalled()
  })

  it.each([
    ['NOT_SIGNED_IN', null],
    ['NO_EMAIL', googleUser({ email: null, emailVerified: false })],
  ])('rejects %s and sends nothing', async (code, user) => {
    await expect(providerFor(user).sendEmailVerification()).rejects.toThrow(
      new RegExp(`^${code}$`),
    )
    expect(sendEmailVerification).not.toHaveBeenCalled()
  })
})
