/**
 * features/permissions/lib/emailOptInSync.ts
 * The mailing-list sync of the email choice: one queue, so the latest
 * choice is sent last; one retry of a failure that may pass; the debt
 * (`emailSyncOwed`) settled only when a sync lands.
 *
 * It shows nothing. It answers what happened, and the caller decides:
 * the person's own tap shows a failure, a background retry does not.
 */

import { reportError } from '@/src/shared/analytics/analytics'
import { EMAIL_SYNC_URL } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { syncEmailSubscription } from '@/src/features/permissions/lib/syncEmailSubscription'

/**
 * `skipped`: the choice changed, nothing was owed, or it cannot be
 * delivered yet (no address, no sync URL; the debt stays). `failed`: the debt
 * stays for a later retry; `revocationOwed` when the failed sync was an
 * unsubscribe that is still the choice.
 */
export type EmailSyncOutcome =
  'synced' | 'skipped' | { failed: true; revocationOwed: boolean }

let emailSyncQueue: Promise<unknown> = Promise.resolve()

const retryable = (error: unknown): boolean => {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? error.status
      : undefined
  return (
    status === undefined ||
    status === 429 ||
    (typeof status === 'number' && status >= 500)
  )
}

const syncWithOneRetry = async (
  enabled: boolean,
  freshToken: boolean,
): Promise<void> => {
  try {
    await syncEmailSubscription(enabled, { freshToken })
  } catch (error) {
    if (!useUIStore.getState().isOnline || !retryable(error)) throw error
    await syncEmailSubscription(enabled, { freshToken })
  }
}

/** Queues the sync of `enabled` for `uid`; the debt stays if it fails. */
export function enqueueEmailOptInSync(
  enabled: boolean,
  uid: string | null,
  { freshToken = false }: { freshToken?: boolean } = {},
): Promise<EmailSyncOutcome> {
  const operation = emailSyncQueue.then(async (): Promise<EmailSyncOutcome> => {
    const current = useConsentStore.getState()
    if (
      !uid ||
      current.choicesUid !== uid ||
      current.emailOptIn !== enabled ||
      !current.emailSyncOwed
    ) {
      return 'skipped'
    }
    // Not deliverable yet, so the debt stays owed and nothing is sent: the
    // backend reads the address from the ID token, and a build without the
    // sync URL has nowhere to send it. useEmailSyncRetry tries again once
    // the account has an address.
    const user = useAuthStore.getState().user
    if (!EMAIL_SYNC_URL || user?.uid !== uid || !user.email) return 'skipped'
    try {
      await syncWithOneRetry(enabled, freshToken)
      useConsentStore.getState().settleEmailSync(uid, enabled)
      return 'synced'
    } catch (error) {
      reportError('[email] subscription sync failed:', error)
      const latest = useConsentStore.getState()
      return {
        failed: true,
        revocationOwed:
          !enabled &&
          latest.choicesUid === uid &&
          latest.emailOptIn === enabled,
      }
    }
  })
  emailSyncQueue = operation
  return operation
}
