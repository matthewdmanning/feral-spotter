import { reportError } from '@/src/shared/analytics/analytics'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { syncEmailSubscription } from '@/src/features/permissions/lib/syncEmailSubscription'

/**
 * Record the choice locally, then sync it to the mailing list. A failed sync
 * is logged, not shown: the choice never blocks the app. The choice stays
 * owed until a sync lands; EmailSubscriptionRuntime retries it.
 */
export function saveEmailOptIn(enabled: boolean): void {
  const store = useConsentStore.getState()
  store.setEmailOptIn(enabled)
  const uid = store.choicesUid
  syncEmailSubscription(enabled)
    .then(() => {
      if (uid) useConsentStore.getState().settleEmailSync(uid, enabled)
    })
    .catch((err) => reportError('[email] subscription sync failed:', err))
}
