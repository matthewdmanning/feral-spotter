/**
 * components/SubmittedQueueRuntime.tsx
 * Keeps submitted Sightings uploading (#590): after start-up, on sign-in,
 * when the connection returns and when the app comes back to the front.
 */

import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import { useUIStore } from '@/src/shared/hooks/useUIStore'

export function SubmittedQueueRuntime() {
  const uid = useAuthStore((s) => (s.isReady ? s.user?.uid : undefined))
  const online = useUIStore((s) => s.isOnline)
  // After start-up cleanup, which settles a draft the queue already took.
  const ready = useDraftStartupStore((s) => s.phase === 'ready')

  useEffect(() => {
    if (!ready || !uid || !online) return
    void processSubmittedQueue({ retryNow: true })
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void processSubmittedQueue({ retryNow: true })
    })
    return () => subscription.remove()
  }, [ready, uid, online])

  return null
}
