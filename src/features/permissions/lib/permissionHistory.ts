import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { randomUUID } from 'expo-crypto'
import {
  CONSENT_VERSION,
  hasAcceptedConsent,
  useConsentStore,
  type DevicePermissionKind,
} from '@/src/shared/consent/useConsentStore'

/**
 * The status grammar the consent endpoint accepts (see
 * functions/src/consent/consentRecords.ts, which keeps the same word lists; a test compares them).
 * Typed words: a library value outside the lists fails typecheck here instead
 * of being refused by the server and dropped from the queue.
 */
export const PERMISSION_STATUS_BASES = [
  'authorized',
  'granted',
  'denied',
  'restricted',
  'undetermined',
  'not-determined',
] as const
export const PERMISSION_STATUS_DETAILS = [
  'fine',
  'coarse',
  'full',
  'reduced',
  'limited',
  'all',
  'none',
  'unknown',
  'unknown-scope',
  'whenInUse',
  'always',
  'askable',
  'blocked',
] as const
export type PermissionStatusBase = (typeof PERMISSION_STATUS_BASES)[number]
export type PermissionStatusDetail = (typeof PERMISSION_STATUS_DETAILS)[number]

export function permissionStatus(
  base: PermissionStatusBase,
  ...details: PermissionStatusDetail[]
): string {
  return [base, ...details].join(':')
}

export function permissionOwner(): string | null {
  const uid = useAuthStore.getState().user?.uid ?? null
  return hasAcceptedConsent() && useConsentStore.getState().activeUid === uid
    ? uid
    : null
}

export function recordPermission(
  uid: string | null,
  kind: DevicePermissionKind,
  status: string,
  granted: boolean,
  source: 'change' | 'request' = 'change',
): void {
  if (!uid || permissionOwner() !== uid) return
  const state = useConsentStore.getState()
  state.recordDevicePermission(uid, {
    kind,
    granted,
    version: CONSENT_VERSION,
    chosenAt: new Date().toISOString(),
    basedOnRevision: state.serverRevision,
    observation: { id: randomUUID(), source, status },
  })
}

/**
 * Record the outcome of a camera permission request. The one writer for every
 * request path (the gate and both camera screens), so each logs the same
 * status words. The outcome of a completed request is granted or denied.
 */
export function recordCameraRequest(
  uid: string | null,
  granted: boolean,
): void {
  recordPermission(
    uid,
    'device_camera',
    permissionStatus(granted ? 'authorized' : 'denied'),
    granted,
    'request',
  )
}
