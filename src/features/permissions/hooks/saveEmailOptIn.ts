import { reportError } from '@/src/shared/analytics/analytics'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { syncEmailSubscription } from '@/src/features/permissions/lib/syncEmailSubscription'
import { showError, useUIStore } from '@/src/shared/hooks/useUIStore'
import { permissionCopy } from '@/src/shared/config/text'

let emailSyncQueue = Promise.resolve()

const syncWithOneRetry = async (
  enabled: boolean,
  freshToken: boolean,
): Promise<void> => {
  try {
    await syncEmailSubscription(enabled, { freshToken })
  } catch (error) {
    const status =
      error && typeof error === 'object' && 'status' in error
        ? error.status
        : undefined
    const retryable =
      status === undefined ||
      status === 429 ||
      (typeof status === 'number' && status >= 500)
    if (!useUIStore.getState().isOnline || !retryable) throw error
    await syncEmailSubscription(enabled, { freshToken })
  }
}

/** Queues the current email choice and preserves its debt when syncing fails. */
export function enqueueEmailOptInSync(
  enabled: boolean,
  uid: string | null,
  { freshToken = false }: { freshToken?: boolean } = {},
): Promise<void> {
  const operation = emailSyncQueue.then(async () => {
    const current = useConsentStore.getState()
    if (
      current.choicesUid !== uid ||
      current.emailOptIn !== enabled ||
      !current.emailSyncOwed
    ) {
      return
    }

    try {
      await syncWithOneRetry(enabled, freshToken)
      if (uid) useConsentStore.getState().settleEmailSync(uid, enabled)
    } catch (error) {
      reportError('[email] subscription sync failed:', error)
      const latest = useConsentStore.getState()
      if (
        !enabled &&
        latest.choicesUid === uid &&
        latest.emailOptIn === enabled
      ) {
        showRevocationError()
      }
    }
  })
  emailSyncQueue = operation
  return operation
}

function showRevocationError(): void {
  // A failed revocation remains owed for the runtime retry.
  showError(
    permissionCopy.emailSyncFailedTitle,
    permissionCopy.emailSyncFailedMessage,
  )
}

/**
 * Records the choice locally, then queues its mailing-list sync. The choice
 * stays owed until a sync lands; EmailSubscriptionRuntime uses the same queue
 * for retries.
 */
export function saveEmailOptIn(enabled: boolean): void {
  const store = useConsentStore.getState()
  store.setEmailOptIn(enabled)
  const uid = store.choicesUid
  void enqueueEmailOptInSync(enabled, uid)
}
