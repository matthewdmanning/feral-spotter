/**
 * features/auth/components/AccountConsentRuntime.tsx
 * Keeps consent choices scoped to the signed-in account and its queued
 * choices on their way to the server (ADR-0009). Mounted once by
 * AppProviders. Sign-in also awaits syncAccountConsent itself, so it can
 * route on restored answers. Concurrent callers share a restore attempt.
 */

import { observeDevicePermissions } from '@/src/features/permissions/lib/permissionHistory'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  flushConsentRecords,
  refreshConsentChoices,
  syncAccountConsent,
} from '@/src/features/auth/lib/accountConsent'
import {
  useConsentHydrated,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

/** How often a session in the foreground re-reads the account's choices. */
export const CHOICES_REFRESH_MS = 15 * 60 * 1000

function flush(uid: string) {
  flushConsentRecords(uid).catch((error) =>
    console.warn('[accountConsent] send', error),
  )
}

export function AccountConsentRuntime() {
  const uid = useAuthStore((s) => s.user?.uid ?? null)
  const authReady = useAuthStore((s) => s.isReady)
  const consentHydrated = useConsentHydrated()
  const pending = useConsentStore(
    (s) =>
      s.pendingRecords.length +
      (uid ? (s.devicePermissionRecords[uid]?.length ?? 0) : 0),
  )
  const disclosureAccepted = useConsentStore((s) => s.accepted)
  const isOnline = useUIStore((s) => s.isOnline)
  const boundUid = useConsentStore((s) => s.choicesUid)

  // Never bind before both stores know their state: an unread consent
  // store or an unreported session would clear real choices.
  useEffect(() => {
    if (!authReady || !consentHydrated) return
    void syncAccountConsent(uid)
  }, [authReady, consentHydrated, uid])

  useEffect(() => {
    if (!uid || boundUid !== uid || pending === 0 || !isOnline) return
    flush(uid)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') flush(uid)
    })
    return () => subscription.remove()
  }, [uid, boundUid, pending, isOnline])

  useEffect(() => {
    if (!uid || boundUid !== uid || !disclosureAccepted) return
    const observe = () => {
      if (AppState.currentState !== 'active') return
      void observeDevicePermissions()
    }
    observe()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') observe()
    })
    return () => subscription.remove()
  }, [uid, boundUid, disclosureAccepted])

  // Another device's Delete My Data moves the account to a new analytics
  // epoch; a session here must learn it, not keep sending under an erased
  // id for its whole lifetime. Re-read the account's choices (epoch
  // included) on every return to the foreground, and periodically while
  // the app stays in front.
  useEffect(() => {
    if (!uid || boundUid !== uid) return
    const refresh = () => {
      if (AppState.currentState === 'active') void refreshConsentChoices(uid)
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh()
    })
    const timer = setInterval(refresh, CHOICES_REFRESH_MS)
    return () => {
      subscription.remove()
      clearInterval(timer)
    }
  }, [uid, boundUid])

  return null
}
