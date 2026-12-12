/**
 * features/permissions/components/EmailSubscriptionRuntime.tsx
 * Delivers an email choice that has not reached the mailing list yet
 * (`emailSyncOwed`). Two causes: a sync that failed (offline, server
 * error), and a Subscribe made before the account had an address — the
 * backend reads the address from the ID token, so that sync cannot land
 * until the user follows the verification link. The debt is persisted, so
 * a restart in between still delivers it. Mounted once by AppProviders.
 */

import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { enqueueEmailOptInSync } from '@/src/features/permissions/lib/emailOptInSync'

export function EmailSubscriptionRuntime() {
  const uid = useAuthStore((s) => s.user?.uid ?? null)
  const email = useAuthStore((s) => s.user?.email ?? null)
  const isOnline = useUIStore((s) => s.isOnline)
  const awaitingAddress = useConsentStore(
    (s) => s.emailSyncOwed && s.emailOptIn === true && s.choicesUid === uid,
  )
  const inFlight = useRef<{ uid: string; promise: Promise<unknown> } | null>(
    null,
  )

  // The choice's own save syncs at once; this only retries. So it runs on
  // what makes a retry able to land — the address, the network, a restart
  // or a return to the foreground — and not when the debt first appears.
  useEffect(() => {
    if (!uid || !email || !isOnline) return
    const retry = () => {
      const s = useConsentStore.getState()
      if (
        inFlight.current?.uid === uid ||
        !s.emailSyncOwed ||
        s.choicesUid !== uid
      )
        return
      const enabled = s.emailOptIn === true
      // A fresh token: a cached one may predate the verified address. A
      // failure here shows nothing: the person did not just act, and the
      // debt waits for the next chance.
      const promise = enqueueEmailOptInSync(enabled, uid, { freshToken: true })
      inFlight.current = { uid, promise }
      void promise.finally(() => {
        if (inFlight.current?.promise === promise) inFlight.current = null
      })
    }
    retry()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry()
    })
    return () => subscription.remove()
  }, [uid, email, isOnline])

  // Following the link happens in a mail app and fires no auth event, so
  // the account is re-read on each return to the foreground meanwhile.
  useEffect(() => {
    if (!uid || email || !awaitingAddress) return
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void authProvider.refreshUser()
    })
    return () => subscription.remove()
  }, [uid, email, awaitingAddress])

  return null
}
