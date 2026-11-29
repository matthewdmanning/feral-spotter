import type { AuthUser, IAuthProvider } from './IAuthProvider'
import { createFirebaseAuthProvider } from './firebaseAuthProvider'
import { USE_FIREBASE_EMULATOR } from '@/src/shared/config/constants'

// Firebase Auth's native module isn't available under Jest, so tests get a
// stub. Everything else — dev and prod, device and emulator — gets real
// Firebase; __DEV__ is true under Jest too, so it can't be the gate here.
const DEV_STUB_USER: AuthUser = {
  uid: 'dev-stub-uid',
  email: 'dev@feralspotter.local',
  displayName: 'Dev Stub',
}

function createDevAuthProvider(): IAuthProvider {
  let currentUser: AuthUser | null = null
  const listeners = new Set<(user: AuthUser | null) => void>()

  const notify = () => listeners.forEach((cb) => cb(currentUser))

  const grantStub = async () => {
    currentUser = DEV_STUB_USER
    notify()
    return currentUser
  }

  return {
    getToken: async () => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
      return 'dev-stub-token'
    },
    getCurrentUser: () => currentUser,
    signInMethod: () => (currentUser ? 'password' : null),
    signInMethods: () => (currentUser ? ['password'] : []),
    emailVerified: () => currentUser !== null,
    // The stub is already a password account and sends no mail: each step
    // only checks that someone is signed in, as the real provider does first.
    linkPassword: async () => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
    },
    sendSignInLink: async () => {},
    isSignInLink: (url) => url.includes('mode=signIn'),
    completeSignInLink: async () => {
      if (currentUser) return { linked: true, isNewUser: false }
      await grantStub()
      return { linked: false, isNewUser: false }
    },
    refreshUser: async () => notify(),
    setDisplayName: async (displayName) => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
      currentUser = { ...currentUser, displayName }
      notify()
    },
    // The stub has no credentials to check: any password proves identity.
    reauthenticate: async () => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
    },
    accountExists: async () => (currentUser ? true : null),
    // Every sign-in path grants the same stub — the mock exists to walk the
    // gated flow without a real provider, so it ignores which one was used.
    signInWithProvider: grantStub,
    signInWithEmail: grantStub,
    registerWithEmail: async (_email, _password, displayName) => {
      currentUser = { ...DEV_STUB_USER, displayName }
      notify()
      return currentUser
    },
    // The stub has no verification mail: the new address applies at once.
    changeEmail: async (newEmail) => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
      currentUser = { ...currentUser, email: newEmail }
      notify()
    },
    // The stub sends no mail; it is a password account, so signed-in resolves.
    sendPasswordReset: async () => {
      if (!currentUser) throw new Error('NOT_SIGNED_IN')
    },
    signOut: async () => {
      currentUser = null
      notify()
    },
    onAuthStateChanged: (cb) => {
      listeners.add(cb)
      cb(currentUser)
      return () => listeners.delete(cb)
    },
  }
}

const isJest = process.env.JEST_WORKER_ID !== undefined

// Dev-only sign-in bypass: any sign-in attempt immediately grants a stub user,
// so the auth-gated flow can be walked on a device without a real Google
// account. Double-guarded — `__DEV__` means a release build can never enable it
// even if the env var leaks in, and the flag is opt-in via gitignored .env.local.
const useMockAuth = __DEV__ && process.env.EXPO_PUBLIC_AUTH_MOCK === 'true'

if (!isJest) {
  const mode = useMockAuth
    ? 'mock'
    : USE_FIREBASE_EMULATOR
      ? 'emulator'
      : 'live'
  console.log(`[firebase] mode: ${mode}`)
}

export const authProvider: IAuthProvider =
  isJest || useMockAuth ? createDevAuthProvider() : createFirebaseAuthProvider()
