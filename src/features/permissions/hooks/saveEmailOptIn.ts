import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { enqueueEmailOptInSync } from '@/src/features/permissions/lib/emailOptInSync'
import { showError } from '@/src/shared/hooks/useUIStore'
import { permissionCopy } from '@/src/shared/config/text'

/**
 * The person's own email choice: recorded locally, then synced. A failed
 * unsubscribe is shown here, because the person just asked for it. The
 * choice stays owed, and EmailSubscriptionRuntime retries it without a
 * dialog.
 */
export async function saveEmailOptIn(enabled: boolean): Promise<void> {
  const store = useConsentStore.getState()
  store.setEmailOptIn(enabled)
  const outcome = await enqueueEmailOptInSync(enabled, store.choicesUid)
  if (typeof outcome === 'object' && outcome.revocationOwed) {
    showError(
      permissionCopy.emailSyncFailedTitle,
      permissionCopy.emailSyncFailedMessage,
    )
  }
}
