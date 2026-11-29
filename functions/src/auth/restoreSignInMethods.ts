/**
 * The repair behind "every account keeps at least one sign-in method" (#400).
 * A modified client can call the SDK's `unlink()` on its last provider and
 * Firebase has no hook to refuse it, so a scheduled sweep finds accounts with
 * no provider and gives one back:
 *
 * - with an email: set a random password nobody knows. That restores the
 *   `password` provider; the person recovers with Reset Password or an email
 *   sign-in link. `emailVerified` is not touched.
 * - without an email: re-link the last federated provider recorded in
 *   `signInMethods/{uid}`; failing that, give the recorded email a random
 *   password. (Unlinking the `password` provider clears the Auth user's own
 *   email, so a stripped password account takes this branch.)
 * - nothing recorded either: nothing can be done; log the uid, move on.
 *
 * It never touches an account that has a provider, or a disabled account, and
 * running it twice changes nothing the second time. The password is created
 * inside the port, so this module never holds, stores or logs it.
 */

import type { LinkedProvider, SignInMethodRecord } from './signInMethods'

/** What the sweep needs to know about one Auth user. */
export interface AuthAccountSummary {
  uid: string
  email?: string
  disabled: boolean
  providerIds: string[]
}

export interface RestorePorts {
  /** One page of Auth users, from `pageToken` or the start. */
  listAccounts(
    pageToken?: string,
  ): Promise<{ accounts: AuthAccountSummary[]; nextPageToken?: string }>
  /** A fresh read of one user; `null` when the account is gone. */
  readAccount(uid: string): Promise<AuthAccountSummary | null>
  /** What was last recorded for the uid (see `signInMethods.ts`). */
  recorded(uid: string): Promise<SignInMethodRecord>
  /**
   * Give the account a random password nobody holds. Restores `password`.
   * `email` is set first when the Auth user has none of its own.
   */
  setUnknownPassword(uid: string, email?: string): Promise<void>
  /** Link a federated provider back to the account. */
  linkProvider(uid: string, provider: LinkedProvider): Promise<void>
}

export interface RestoreSummary {
  checked: number
  passwordRestored: number
  providerRelinked: number
  /** No email and no recorded provider: nothing to restore from. */
  unrecoverable: number
  failed: number
}

type RestoreLog = Pick<Console, 'warn' | 'error' | 'info'>

const needsRepair = (account: AuthAccountSummary) =>
  !account.disabled && account.providerIds.length === 0

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code ?? 'unknown'

export async function restoreMissingSignInMethods(
  ports: RestorePorts,
  log: RestoreLog = console,
): Promise<RestoreSummary> {
  const summary: RestoreSummary = {
    checked: 0,
    passwordRestored: 0,
    providerRelinked: 0,
    unrecoverable: 0,
    failed: 0,
  }

  const repair = async (listed: AuthAccountSummary) => {
    // The listing may be seconds old: a provider linked since then settles it.
    const account = await ports.readAccount(listed.uid)
    if (!account || !needsRepair(account)) return

    if (account.email) {
      await ports.setUnknownPassword(account.uid)
      summary.passwordRestored += 1
      return
    }
    // The Auth user has no address: unlinking the password provider clears
    // it. A recorded provider comes first, because it proves an identity the
    // person still holds, where a recorded address may since have moved on.
    const recorded = await ports.recorded(account.uid)
    const [provider] = recorded.providers
    if (provider) {
      await ports.linkProvider(account.uid, provider)
      summary.providerRelinked += 1
      return
    }
    if (recorded.email) {
      await ports.setUnknownPassword(account.uid, recorded.email)
      summary.passwordRestored += 1
      return
    }
    summary.unrecoverable += 1
    log.warn(
      `[signin-methods] no sign-in method, no email, no record uid=${account.uid}`,
    )
  }

  let pageToken: string | undefined
  do {
    const page = await ports.listAccounts(pageToken)
    pageToken = page.nextPageToken
    for (const account of page.accounts) {
      summary.checked += 1
      if (!needsRepair(account)) continue
      // One account's failure must not abandon the rest of the sweep.
      try {
        await repair(account)
      } catch (error) {
        summary.failed += 1
        log.error(
          `[signin-methods] restore failed uid=${account.uid} code=${errorCode(error)}`,
        )
      }
    }
  } while (pageToken)

  if (
    summary.passwordRestored + summary.providerRelinked + summary.failed >
    0
  ) {
    log.info(`[signin-methods] ${JSON.stringify(summary)}`)
  }
  return summary
}
