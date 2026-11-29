import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  getAuth,
  EmailAuthProvider,
  linkWithCredential,
  reload,
  updateProfile,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  parseActionCodeURL,
  getAdditionalUserInfo,
} from '@react-native-firebase/auth'
import {
  EMAIL_LINK_STORAGE_KEY,
  createFirebaseAuthProvider,
} from '@/src/features/auth/lib/firebaseAuthProvider'

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EMAIL_LINK_URL: 'https://app.example.com/emailSignIn',
  EMAIL_LINK_DOMAIN: 'app.example.com',
  EMAIL_LINK_ENABLED: true,
  ANDROID_PACKAGE_NAME: 'com.example.app',
  IOS_BUNDLE_ID: undefined,
}))

// The mocked module object itself: an `import *` copy would not reach the provider.
const constants = jest.requireMock<Record<string, unknown>>(
  '@/src/shared/config/constants',
)

/**
 * #400, the provider half of "switch to email sign-in". Catches: a password
 * or link added for an address the account does not own, or before it is
 * verified; a link finished for the wrong account; an email-link sign-in that
 * cannot find its address; a link or unlink the screens never see because
 * Firebase fires no auth event for it; a missing or misread link route.
 */

const LINK = 'https://app.example.com/__/auth/links?mode=signIn&oobCode=c'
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

  it('is empty and unverified when signed out', () => {
    const provider = providerFor(null)
    expect(provider.signInMethods()).toEqual([])
    expect(provider.emailVerified()).toBe(false)
  })

  it('reports the account email verification', () => {
    expect(providerFor(googleUser()).emailVerified()).toBe(true)
    expect(
      providerFor(googleUser({ emailVerified: false })).emailVerified(),
    ).toBe(false)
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

  it('does nothing when signed out', async () => {
    const provider = providerFor(null)
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)
    await provider.refreshUser()
    expect(reload).not.toHaveBeenCalled()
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

describe('sendSignInLink', () => {
  it('sends a link that opens in the app, and keeps the address for completion', async () => {
    const auth = { currentUser: null }
    jest.mocked(getAuth).mockReturnValueOnce(auth as never)

    await createFirebaseAuthProvider().sendSignInLink(' cat@example.com ')

    expect(sendSignInLinkToEmail).toHaveBeenCalledWith(
      auth,
      'cat@example.com',
      {
        url: 'https://app.example.com/emailSignIn',
        handleCodeInApp: true,
        android: { packageName: 'com.example.app', installApp: true },
        linkDomain: 'app.example.com',
      },
    )
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBe(
      'cat@example.com',
    )
  })

  it('refuses to send when no link domain is set: the link could not open the app', async () => {
    // Finding: with only the link page set, a link was sent that the app's
    // App Link and +native-intent (link domain only) can never open.
    jest.replaceProperty(constants, 'EMAIL_LINK_DOMAIN', undefined)
    jest.replaceProperty(constants, 'EMAIL_LINK_ENABLED', false)
    await expect(
      providerFor(null).sendSignInLink('cat@example.com'),
    ).rejects.toThrow(/^EMAIL_LINK_NOT_CONFIGURED$/)
    expect(sendSignInLinkToEmail).not.toHaveBeenCalled()
  })

  it('rejects EMAIL_LINK_NOT_CONFIGURED without sending when the link page is unset', async () => {
    jest.replaceProperty(constants, 'EMAIL_LINK_URL', undefined)
    await expect(
      providerFor(null).sendSignInLink('cat@example.com'),
    ).rejects.toThrow(/^EMAIL_LINK_NOT_CONFIGURED$/)
    expect(sendSignInLinkToEmail).not.toHaveBeenCalled()
  })

  it('keeps no address when sending fails', async () => {
    jest.mocked(sendSignInLinkToEmail).mockRejectedValueOnce(new Error('net'))
    await expect(
      providerFor(null).sendSignInLink('cat@example.com'),
    ).rejects.toThrow('net')
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBeNull()
  })
})

describe('isSignInLink', () => {
  it('accepts a link in sign-in mode and refuses anything else', () => {
    const provider = providerFor(null)
    jest
      .mocked(parseActionCodeURL)
      .mockReturnValueOnce({ operation: 'EMAIL_SIGNIN' } as never)
    expect(provider.isSignInLink(LINK)).toBe(true)

    jest
      .mocked(parseActionCodeURL)
      .mockReturnValueOnce({ operation: 'PASSWORD_RESET' } as never)
    expect(provider.isSignInLink(LINK)).toBe(false)

    jest.mocked(parseActionCodeURL).mockReturnValueOnce(null)
    expect(provider.isSignInLink('feralspotter://home')).toBe(false)
  })

  it('refuses a malformed link instead of throwing', () => {
    // Finding: the parser throws on a bad query (e.g. `%zz`), and the throw
    // escaped to the email-link screen.
    jest.mocked(parseActionCodeURL).mockImplementationOnce(() => {
      throw new URIError('URI malformed')
    })
    expect(providerFor(null).isSignInLink(`${LINK}&x=%zz`)).toBe(false)
  })
})

describe('completeSignInLink', () => {
  it('rejects LINK_EMAIL_UNKNOWN when no address was given or kept', async () => {
    await expect(providerFor(null).completeSignInLink(LINK)).rejects.toThrow(
      /^LINK_EMAIL_UNKNOWN$/,
    )
    expect(signInWithEmailLink).not.toHaveBeenCalled()
  })

  it('signed in, links the link to the account and re-publishes it', async () => {
    const user = googleUser()
    const credential = { providerId: 'password' }
    jest
      .mocked(EmailAuthProvider.credentialWithLink)
      .mockReturnValueOnce(credential as never)
    await AsyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'Cat@Example.com')

    await expect(providerFor(user).completeSignInLink(LINK)).resolves.toEqual({
      linked: true,
      isNewUser: false,
    })

    expect(EmailAuthProvider.credentialWithLink).toHaveBeenCalledWith(
      'Cat@Example.com',
      LINK,
    )
    expect(linkWithCredential).toHaveBeenCalledWith(user, credential)
    expect(reload).toHaveBeenCalledWith(user)
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBeNull()
  })

  it('signed in, rejects LINK_EMAIL_MISMATCH for another address and keeps the stored one', async () => {
    await AsyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'other@example.com')

    await expect(
      providerFor(googleUser()).completeSignInLink(LINK),
    ).rejects.toThrow(/^LINK_EMAIL_MISMATCH$/)

    expect(linkWithCredential).not.toHaveBeenCalled()
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBe(
      'other@example.com',
    )
  })

  it('an address passed in wins over the stored one', async () => {
    await AsyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'other@example.com')
    await expect(
      providerFor(googleUser()).completeSignInLink(LINK, 'cat@example.com'),
    ).resolves.toEqual({ linked: true, isNewUser: false })
  })

  it('signed out, signs in with the link and reports a new account', async () => {
    const auth = { currentUser: null }
    jest.mocked(getAuth).mockReturnValueOnce(auth as never)
    const result = { user: googleUser() }
    jest.mocked(signInWithEmailLink).mockResolvedValueOnce(result as never)
    jest
      .mocked(getAdditionalUserInfo)
      .mockReturnValueOnce({ isNewUser: true } as never)
    await AsyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'cat@example.com')

    await expect(
      createFirebaseAuthProvider().completeSignInLink(LINK),
    ).resolves.toEqual({ linked: false, isNewUser: true })

    expect(signInWithEmailLink).toHaveBeenCalledWith(
      auth,
      'cat@example.com',
      LINK,
    )
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBeNull()
  })

  it('signed out, an existing account is not new', async () => {
    jest
      .mocked(signInWithEmailLink)
      .mockResolvedValueOnce({ user: googleUser() } as never)
    jest.mocked(getAdditionalUserInfo).mockReturnValueOnce(null)
    await expect(
      providerFor(null).completeSignInLink(LINK, 'cat@example.com'),
    ).resolves.toEqual({ linked: false, isNewUser: false })
  })

  it('keeps the stored address when Firebase refuses the link, so a retry can use it', async () => {
    jest.mocked(signInWithEmailLink).mockRejectedValueOnce(
      Object.assign(new Error('expired'), {
        code: 'auth/expired-action-code',
      }),
    )
    await AsyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'cat@example.com')

    await expect(providerFor(null).completeSignInLink(LINK)).rejects.toThrow(
      'expired',
    )
    expect(await AsyncStorage.getItem(EMAIL_LINK_STORAGE_KEY)).toBe(
      'cat@example.com',
    )
  })
})
