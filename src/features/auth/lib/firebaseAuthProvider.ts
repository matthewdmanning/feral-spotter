import {
  getAuth,
  connectAuthEmulator,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reload,
  linkWithCredential,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  parseActionCodeURL,
  getAdditionalUserInfo,
  ActionCodeOperation,
  GoogleAuthProvider,
  OAuthProvider,
  FacebookAuthProvider,
  onAuthStateChanged,
  updateProfile,
  verifyBeforeUpdateEmail,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  type User,
} from '@react-native-firebase/auth'
import type { AuthUser, IAuthProvider, SignInMethod } from './IAuthProvider'
import {
  assertFederatedProviderReleased,
  type FederatedProviderId,
} from './authProviders'
import { getGoogleTokens, googleSignOut } from './GoogleSignIn'
import { getAppleCredentialInput } from './AppleSignIn'
import { getFacebookAccessToken, facebookSignOut } from './FacebookSignIn'
import {
  ANDROID_PACKAGE_NAME,
  AUTH_EMULATOR_PORT,
  EMAIL_LINK_DOMAIN,
  EMAIL_LINK_ENABLED,
  EMAIL_LINK_URL,
  IOS_BUNDLE_ID,
  USE_FIREBASE_EMULATOR,
  FIREBASE_EMULATOR_HOST,
} from '@/src/shared/config/constants'
import { asyncStorage } from '@/src/shared/lib/storage'

/**
 * Where the address an email sign-in link was sent to waits for the link to
 * come back. Cleared once the link is used; an account deletion wipes the
 * device's AsyncStorage.
 */
export const EMAIL_LINK_STORAGE_KEY = 'auth.emailLinkAddress'

const SIGN_IN_METHODS: Record<string, SignInMethod> = {
  password: 'password',
  'google.com': 'google',
  'apple.com': 'apple',
  'facebook.com': 'facebook',
}

/** Errors that mean the account no longer exists on the server. */
const GONE_ACCOUNT_CODES = [
  'auth/user-not-found',
  'auth/user-disabled',
  'auth/user-token-expired',
]

function toAuthUser(user: User | null): AuthUser | null {
  if (!user) return null
  return { uid: user.uid, email: user.email, displayName: user.displayName }
}

function signInMethodOf(user: User | null): SignInMethod | null {
  for (const { providerId } of user?.providerData ?? []) {
    const method = SIGN_IN_METHODS[providerId]
    if (method) return method
  }
  return null
}

function signInMethodsOf(user: User | null): SignInMethod[] {
  const methods = new Set<SignInMethod>()
  for (const { providerId } of user?.providerData ?? []) {
    const method = SIGN_IN_METHODS[providerId]
    if (method) methods.add(method)
  }
  return [...methods]
}

async function credentialForProvider(providerId: FederatedProviderId) {
  // Decorator-style gate: blocks not-yet-released providers (Apple/Facebook)
  // from running their unverified native flow until their version tag is met.
  assertFederatedProviderReleased(providerId)

  switch (providerId) {
    case 'google': {
      const tokens = await getGoogleTokens()
      if (!tokens) throw new Error('NO_GOOGLE_ID_TOKEN')
      return GoogleAuthProvider.credential(tokens.idToken, tokens.accessToken)
    }
    case 'apple': {
      const { identityToken, rawNonce } = await getAppleCredentialInput()
      // v25: AppleAuthProvider is deprecated in favour of OAuthProvider('apple.com').
      return new OAuthProvider('apple.com').credential({
        idToken: identityToken,
        rawNonce,
      })
    }
    case 'facebook': {
      const accessToken = await getFacebookAccessToken()
      return FacebookAuthProvider.credential(accessToken)
    }
    default:
      throw new Error(`UNSUPPORTED_PROVIDER: ${providerId as string}`)
  }
}

export function createFirebaseAuthProvider(): IAuthProvider {
  const auth = getAuth()

  if (USE_FIREBASE_EMULATOR) {
    const emulatorUrl = `http://${FIREBASE_EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`
    connectAuthEmulator(auth, emulatorUrl)
    // connectAuthEmulator never fails on its own — it just points the SDK at
    // this URL. If nothing's actually listening there, sign-in would only
    // fail later with a generic network error. Ping it now so a forgotten
    // `firebase emulators:start` is loud and immediate instead.
    fetch(emulatorUrl).catch(() => {
      console.error(
        `[firebaseAuthProvider] EXPO_PUBLIC_USE_FIREBASE_EMULATOR is set but the Auth emulator at ${FIREBASE_EMULATOR_HOST}:${AUTH_EMULATOR_PORT} is unreachable. Run \`firebase emulators:start\` before test-driving in emulator mode.`,
      )
    })
  }

  // Firebase reports sign-in before Registration sets the profile name, and a
  // profile update fires no auth event, so Registration re-notifies listeners.
  const listeners = new Set<(user: AuthUser | null) => void>()

  // Linking or unlinking a provider fires no auth event, so the account is
  // reloaded and re-published for screens that read its sign-in methods.
  const refreshUser = async () => {
    const user = auth.currentUser
    if (!user) return
    try {
      await reload(user)
    } catch {
      // Offline: re-publish the account as the device holds it.
    }
    const current = toAuthUser(auth.currentUser)
    listeners.forEach((cb) => cb(current))
  }

  return {
    getToken: async (forceRefresh = false) => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      // Non-force-refresh: a still-valid cached token resolves without a
      // network round trip. An expired one is refreshed over the network,
      // so offline it rejects; callers treat that as a failed request.
      return user.getIdToken(forceRefresh)
    },
    getCurrentUser: () => toAuthUser(auth.currentUser),
    signInWithProvider: async (providerId) => {
      const credential = await credentialForProvider(providerId)
      const { user } = await signInWithCredential(auth, credential)
      return toAuthUser(user) as AuthUser
    },
    signInWithEmail: async (email, password) => {
      const { user } = await signInWithEmailAndPassword(auth, email, password)
      return toAuthUser(user) as AuthUser
    },
    registerWithEmail: async (email, password, displayName) => {
      const { user } = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      )
      await updateProfile(user, { displayName })
      const named = { ...(toAuthUser(user) as AuthUser), displayName }
      listeners.forEach((cb) => cb(named))
      return named
    },
    changeEmail: async (newEmail) => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      await verifyBeforeUpdateEmail(user, newEmail)
    },
    sendPasswordReset: async () => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      if (signInMethodOf(user) !== 'password') {
        throw new Error('NOT_PASSWORD_ACCOUNT')
      }
      if (!user.email) throw new Error('NO_EMAIL')
      await sendPasswordResetEmail(auth, user.email)
    },
    signInMethod: () => signInMethodOf(auth.currentUser),
    signInMethods: () => signInMethodsOf(auth.currentUser),
    emailVerified: () => auth.currentUser?.emailVerified ?? false,
    linkPassword: async (password) => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      if (!user.email) throw new Error('NO_EMAIL')
      if (!user.emailVerified) throw new Error('EMAIL_NOT_VERIFIED')
      await linkWithCredential(
        user,
        EmailAuthProvider.credential(user.email, password),
      )
      await refreshUser()
    },
    sendSignInLink: async (email) => {
      // Both: a link that cannot open the app (no link domain) is no use.
      if (!EMAIL_LINK_ENABLED || !EMAIL_LINK_URL)
        throw new Error('EMAIL_LINK_NOT_CONFIGURED')
      const address = email.trim()
      await sendSignInLinkToEmail(auth, address, {
        url: EMAIL_LINK_URL,
        handleCodeInApp: true,
        ...(ANDROID_PACKAGE_NAME && {
          android: { packageName: ANDROID_PACKAGE_NAME, installApp: true },
        }),
        ...(IOS_BUNDLE_ID && { iOS: { bundleId: IOS_BUNDLE_ID } }),
        ...(EMAIL_LINK_DOMAIN && { linkDomain: EMAIL_LINK_DOMAIN }),
      })
      await asyncStorage.setItem(EMAIL_LINK_STORAGE_KEY, address)
    },
    // The same check the native SDK makes, without its asynchronous bridge:
    // an action link in "sign in" mode, bare or wrapped in a deep link.
    // A malformed query (bad percent-encoding) throws in the parser: that is
    // not a sign-in link either.
    isSignInLink: (url) => {
      try {
        return (
          parseActionCodeURL(url)?.operation ===
          ActionCodeOperation.EMAIL_SIGNIN
        )
      } catch {
        return false
      }
    },
    completeSignInLink: async (url, email) => {
      const address = (
        email ?? (await asyncStorage.getItem(EMAIL_LINK_STORAGE_KEY))
      )?.trim()
      if (!address) throw new Error('LINK_EMAIL_UNKNOWN')
      const user = auth.currentUser
      if (user) {
        if (user.email?.toLowerCase() !== address.toLowerCase()) {
          throw new Error('LINK_EMAIL_MISMATCH')
        }
        await linkWithCredential(
          user,
          EmailAuthProvider.credentialWithLink(address, url),
        )
        await asyncStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
        await refreshUser()
        return { linked: true, isNewUser: false }
      }
      const credential = await signInWithEmailLink(auth, address, url)
      await asyncStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
      return {
        linked: false,
        isNewUser: getAdditionalUserInfo(credential)?.isNewUser ?? false,
      }
    },
    refreshUser,
    setDisplayName: async (displayName) => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      // A profile update fires no auth event: re-publish the named account.
      await updateProfile(user, { displayName })
      const named = { ...(toAuthUser(user) as AuthUser), displayName }
      listeners.forEach((cb) => cb(named))
    },
    reauthenticate: async (password) => {
      const user = auth.currentUser
      if (!user) throw new Error('NOT_SIGNED_IN')
      const method = SIGN_IN_METHODS[user.providerData[0]?.providerId ?? '']
      if (!method) throw new Error('UNSUPPORTED_PROVIDER')
      const credential =
        method === 'password'
          ? EmailAuthProvider.credential(user.email ?? '', password ?? '')
          : await credentialForProvider(method)
      await reauthenticateWithCredential(user, credential)
    },
    accountExists: async () => {
      const user = auth.currentUser
      if (!user) return null
      try {
        await reload(user)
        return true
      } catch (error) {
        const code = (error as { code?: string }).code ?? ''
        return GONE_ACCOUNT_CODES.includes(code) ? false : null
      }
    },
    signOut: async () => {
      // Sign out of every federated SDK that keeps its own session, then Firebase.
      await Promise.allSettled([googleSignOut(), facebookSignOut()])
      await firebaseSignOut(auth)
    },
    onAuthStateChanged: (cb) => {
      listeners.add(cb)
      const unsubscribe = onAuthStateChanged(auth, (user) =>
        cb(toAuthUser(user)),
      )
      return () => {
        listeners.delete(cb)
        unsubscribe()
      }
    },
  }
}
