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
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { syncEmailSubscription } from '@/src/features/permissions/lib/syncEmailSubscription'

/**
 * `skipped`: the choice changed, or nothing was owed. `failed`: the debt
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
      current.choicesUid !== uid ||
      current.emailOptIn !== enabled ||
      !current.emailSyncOwed
    ) {
      return 'skipped'
    }
    try {
      await syncWithOneRetry(enabled, freshToken)
      if (uid) useConsentStore.getState().settleEmailSync(uid, enabled)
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
