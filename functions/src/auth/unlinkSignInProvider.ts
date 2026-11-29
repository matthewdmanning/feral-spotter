/**
 * The callable behind "switch to email sign-in" (#400): unlink a provider
 * (Google, Apple or Facebook) from the caller's account. The rule that an
 * account never loses its last sign-in method is enforced here, not in the
 * app: the app adds the email fallback first, and this refuses to unlink
 * unless that fallback is already on the account.
 *
 * The caller is the account that changes: the uid comes from the verified
 * token. Only the provider to unlink comes from the request, and only a
 * known app id is accepted.
 */

import { HttpsError } from 'firebase-functions/v2/https'
import {
  RECENT_SIGN_IN_SECONDS,
  type DeleteAccountRequest,
} from '../erasure/deleteAccount'

/** The app's ids for the providers that can be unlinked. */
const FIREBASE_PROVIDER_IDS = {
  google: 'google.com',
  apple: 'apple.com',
  facebook: 'facebook.com',
} as const

/** The email provider: a password or an email sign-in link. */
const EMAIL_PROVIDER_ID = 'password'

/** What the callable needs to know about the account. */
export interface AccountSignInState {
  /** Provider ids linked to the account, e.g. 'google.com', 'password'. */
  providerIds: string[]
  emailVerified: boolean
}

export interface UnlinkPorts {
  readAccount(uid: string): Promise<AccountSignInState>
  /** Remove the provider from the account. */
  unlinkProvider(uid: string, firebaseProviderId: string): Promise<void>
  /**
   * Record the providers the account has now (see `signInMethods.ts`), so a
   * client that later strips the rest leaves the repair something to restore.
   */
  recordSignInMethods(uid: string): Promise<void>
}

function requestedProvider(data: unknown): string {
  const providerId = (data as { providerId?: unknown } | null)?.providerId
  if (
    typeof providerId !== 'string' ||
    !Object.hasOwn(FIREBASE_PROVIDER_IDS, providerId)
  ) {
    throw new HttpsError(
      'invalid-argument',
      'providerId must be google, apple or facebook.',
    )
  }
  return FIREBASE_PROVIDER_IDS[providerId as keyof typeof FIREBASE_PROVIDER_IDS]
}

export async function handleUnlinkSignInProvider(
  request: DeleteAccountRequest,
  ports: UnlinkPorts,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<{ unlinked: true }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to switch sign-in method.')
  }
  const firebaseProviderId = requestedProvider(request.data)
  const authTime = request.auth.token.auth_time ?? 0
  if (nowSeconds - authTime > RECENT_SIGN_IN_SECONDS) {
    throw new HttpsError('failed-precondition', 'requires-recent-login')
  }

  const { uid } = request.auth
  const account = await ports.readAccount(uid)
  // Read from the server, never from the token: the token can predate a link.
  if (!account.providerIds.includes(EMAIL_PROVIDER_ID)) {
    throw new HttpsError('failed-precondition', 'no-fallback')
  }
  // Already unlinked (a retry after a lost answer): the fallback is there,
  // so the account is in the state the caller asked for.
  if (!account.providerIds.includes(firebaseProviderId)) {
    // The lost answer may also have lost the record write: redo it.
    await recordRemaining(uid, ports)
    return { unlinked: true }
  }
  if (!account.emailVerified) {
    throw new HttpsError('failed-precondition', 'email-not-verified')
  }
  await ports.unlinkProvider(uid, firebaseProviderId)
  await recordRemaining(uid, ports)
  return { unlinked: true }
}

/**
 * Best effort: the unlink has happened, so a failed record must not fail the
 * callable. The caller's retry takes the branch above and records again.
 */
async function recordRemaining(uid: string, ports: UnlinkPorts): Promise<void> {
  try {
    await ports.recordSignInMethods(uid)
  } catch (error) {
    console.error(
      `[signin-methods] record failed uid=${uid} code=${(error as { code?: unknown }).code ?? 'unknown'}`,
    )
  }
}
