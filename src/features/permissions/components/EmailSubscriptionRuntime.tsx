/**
 * features/permissions/components/EmailSubscriptionRuntime.tsx
 * Finishes a Subscribe made before the account had an address. The backend
 * reads the address from the ID token, so that first sync cannot land; once
 * the user follows the verification link and the account shows its address,
 * the opt-in is synced again. Mounted once by AppProviders.
 */

import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { reportError } from '@/src/shared/analytics/analytics'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { syncEmailSubscription } from '@/src/features/permissions/lib/syncEmailSubscription'

export function EmailSubscriptionRuntime() {
  const uid = useAuthStore((s) => s.user?.uid ?? null)
  const email = useAuthStore((s) => s.user?.email ?? null)
  const optedIn = useConsentStore((s) => s.emailOptIn === true)
  const seen = useRef<{ uid: string | null; email: string | null }>({
    uid,
    email,
  })

  // The address arrived for the same account: sync the standing opt-in.
  useEffect(() => {
    const before = seen.current
    seen.current = { uid, email }
    if (!optedIn || !uid || !email) return
    if (before.uid !== uid || before.email !== null) return
    syncEmailSubscription(true, { freshToken: true }).catch((err) =>
      reportError('[email] subscription sync failed:', err),
    )
  }, [uid, email, optedIn])

  // Following the link happens in a mail app and fires no auth event, so
  // the account is re-read on each return to the foreground meanwhile.
  useEffect(() => {
    if (!uid || email || !optedIn) return
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void authProvider.refreshUser()
    })
    return () => subscription.remove()
  }, [uid, email, optedIn])

  return null
}
