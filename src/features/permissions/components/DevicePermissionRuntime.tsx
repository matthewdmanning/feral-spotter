/**
 * features/permissions/components/DevicePermissionRuntime.tsx
 * Reads the device permissions while an account with an accepted disclosure is
 * signed in, on mount and each time the app returns to the foreground, so a
 * change made in system Settings is recorded (ADR-0009, 2026-12-02 amendment).
 * Renders nothing.
 */

import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { observeDevicePermissions } from '@/src/features/permissions/lib/observeDevicePermissions'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

export function DevicePermissionRuntime() {
  const uid = useAuthStore((s) => s.user?.uid ?? null)
  const boundUid = useConsentStore((s) => s.choicesUid)
  // The current version, not just any: a cached older acceptance records
  // nothing, and the baseline must run when the user accepts the new one.
  const disclosureAccepted = useConsentStore(
    (s) => s.accepted && s.acceptedVersion === CONSENT_VERSION,
  )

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

  return null
}
