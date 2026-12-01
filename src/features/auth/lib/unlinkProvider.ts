/**
 * features/auth/lib/unlinkProvider.ts
 * The app's side of "switch to email sign-in" (#400): ask the server to
 * unlink a Google, Apple or Facebook provider once the account has its email
 * fallback. The server enforces that the account keeps a sign-in method; the
 * app never unlinks on its own.
 *
 * This speaks the callable protocol directly, like `callDeletionCallable` in
 * src/workflows/account-deletion/lib/accountDeletion.ts. That function is not
 * imported: auth is a lower level than workflows and may not import it.
 */

import { authProvider } from '@/src/features/auth/lib'
import type { FederatedProviderId } from '@/src/features/auth/lib/authProviders'
import { reportError } from '@/src/shared/analytics/analytics'
import { UNLINK_PROVIDER_URL } from '@/src/shared/config/constants'

/** The server's own refusals the app tells apart; any other refusal is UNLINK_REFUSED. */
const SERVER_REFUSALS = [
  'requires-recent-login',
  'no-fallback',
  'email-not-verified',
] as const

/**
 * Re-publish the account so screens re-read its sign-in methods. A failed
 * re-read never changes the outcome: the server's answer stands.
 */
const republishAccount = () =>
  authProvider
    .refreshUser()
    .catch((error) => reportError('[auth] refresh after unlink failed:', error))

/**
 * Unlink `providerId` from the signed-in account. The token is refreshed so
 * it carries the sign-in time of the re-authentication just done. Resolves
 * once the server answers `unlinked`, after the account is re-published so
 * screens re-read its sign-in methods.
 *
 * Rejects with the server's refusal as the message: 'requires-recent-login',
 * 'no-fallback' or 'email-not-verified'; 'UNLINK_REFUSED' for any other
 * refusal; 'UNLINK_UNCONFIRMED' when no answer came or it was unreadable,
 * so the provider may or may not be unlinked.
 */
export async function unlinkProviderOnServer(
  providerId: FederatedProviderId,
): Promise<void> {
  const url = UNLINK_PROVIDER_URL
  if (!url) throw new Error('UNLINK_PROVIDER_URL is not set')
  const token = await authProvider.getToken(true)
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: { providerId } }),
    })
  } catch {
    await republishAccount()
    throw new Error('UNLINK_UNCONFIRMED')
  }
  const body = (await response.json().catch(() => null)) as {
    result?: { unlinked?: boolean }
    error?: { message?: string }
  } | null
  if (response.ok && body?.result?.unlinked) {
    await republishAccount()
    return
  }
  const refusal = SERVER_REFUSALS.find(
    (message) => message === body?.error?.message,
  )
  if (refusal) throw new Error(refusal)
  // A callable error body is the server's own refusal; anything else is not.
  if (body?.error) throw new Error('UNLINK_REFUSED')
  // The answer is lost: a later read of the account shows what happened.
  await republishAccount()
  throw new Error('UNLINK_UNCONFIRMED')
}
