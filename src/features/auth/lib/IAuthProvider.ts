import type { FederatedProviderId } from './authProviders'

export interface AuthUser {
  uid: string
  email: string | null
  /** Account profile name: from the federated provider, or entered at email Registration. */
  displayName?: string | null
}

/** How the signed-in account proves who it is: a password or a provider. */
export type SignInMethod = 'password' | FederatedProviderId

export interface IAuthProvider {
  /** `forceRefresh` fetches a new token, e.g. to carry a fresh sign-in time. */
  getToken(forceRefresh?: boolean): Promise<string>
  getCurrentUser(): AuthUser | null
  /** Federated Sign-In through an external provider portal (Google/Apple/Facebook). */
  signInWithProvider(providerId: FederatedProviderId): Promise<AuthUser>
  /** Sign in to an existing email/password account (non-federated path). */
  signInWithEmail(email: string, password: string): Promise<AuthUser>
  /** Registration: create a new email/password account with its name, and sign in. */
  registerWithEmail(
    email: string,
    password: string,
    displayName: string,
  ): Promise<AuthUser>
  /**
   * Start an email change. The new address takes effect once the user follows
   * the verification link sent to it. Rejects `auth/requires-recent-login`
   * when the session is too old; the user must sign in again first.
   */
  changeEmail(newEmail: string): Promise<void>
  /**
   * Send Firebase's password reset email to the signed-in account's own
   * address. Rejects 'NOT_SIGNED_IN' when signed out, 'NOT_PASSWORD_ACCOUNT'
   * when the sign-in method is not a password, and 'NO_EMAIL' when the account
   * has no email address.
   */
  sendPasswordReset(): Promise<void>
  /** The signed-in account's sign-in method; null when signed out or unknown. */
  signInMethod(): SignInMethod | null
  /**
   * Every sign-in method linked to the signed-in account; empty when signed
   * out. 'password' stands for the email provider, so an account that signs
   * in with an email link lists it too.
   */
  signInMethods(): SignInMethod[]
  /** Whether the signed-in account's email is verified; false when signed out. */
  emailVerified(): boolean
  /**
   * Add a password to the signed-in account, for its own email address. The
   * account's other methods stay. Rejects 'NOT_SIGNED_IN', 'NO_EMAIL' when
   * the account has no email address, and 'EMAIL_NOT_VERIFIED'. Re-publishes
   * the user once linked.
   */
  linkPassword(password: string): Promise<void>
  /**
   * Email a sign-in link to `email` and keep the address on the device to
   * finish the sign-in. Rejects 'EMAIL_LINK_NOT_CONFIGURED' when the app has
   * no link page set up.
   */
  sendSignInLink(email: string): Promise<void>
  /** Whether `url` is an email sign-in link, so a deep link can be routed to {@link completeSignInLink}. */
  isSignInLink(url: string): boolean
  /**
   * Finish an email sign-in link. `email` defaults to the address kept by
   * {@link sendSignInLink}; with neither, rejects 'LINK_EMAIL_UNKNOWN'.
   * Signed in, the link is added to the account (`linked: true`) and its
   * address must be the account's, else 'LINK_EMAIL_MISMATCH'. Signed out,
   * it signs in (`linked: false`; `isNewUser` when that made the account).
   */
  completeSignInLink(
    url: string,
    email?: string,
  ): Promise<{ linked: boolean; isNewUser: boolean }>
  /**
   * Set the signed-in account's profile name, e.g. for a new account made by
   * an email sign-in link, which has none. Re-publishes the user. Rejects
   * 'NOT_SIGNED_IN'.
   */
  setDisplayName(displayName: string): Promise<void>
  /**
   * Reload the signed-in account and re-publish it to `onAuthStateChanged`
   * listeners, so a screen re-reads {@link signInMethods} after a link or an
   * unlink. Never rejects: when the reload fails (offline), the account as
   * the device holds it is re-published.
   */
  refreshUser(): Promise<void>
  /**
   * Prove the signed-in user's identity again, for security-sensitive steps
   * such as account deletion. A provider account opens its sign-in sheet; a
   * password account needs `password`. Rejects 'SIGN_IN_CANCELLED' when the
   * user dismisses the sheet.
   */
  reauthenticate(password?: string): Promise<void>
  /**
   * Whether the signed-in account still exists on the server: false once it
   * is deleted or disabled, null when that cannot be told (offline, or
   * signed out).
   */
  accountExists(): Promise<boolean | null>
  signOut(): Promise<void>
  onAuthStateChanged(cb: (user: AuthUser | null) => void): () => void
}
