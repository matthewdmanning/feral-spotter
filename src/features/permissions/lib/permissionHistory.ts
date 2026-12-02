import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { randomUUID } from 'expo-crypto'
import {
  CONSENT_VERSION,
  hasAcceptedConsent,
  useConsentStore,
  type DevicePermissionKind,
} from '@/src/shared/consent/useConsentStore'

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

/** Load platform adapters only after the account is ready. */
export async function observeDevicePermissions(): Promise<void> {
  await Promise.allSettled([
    import('./cameraPermission').then(({ cameraPermission }) =>
      cameraPermission.check(),
    ),
    import('./locationPermission').then(({ locationPermission }) =>
      locationPermission.check(),
    ),
    import('./libraryPermission').then(({ libraryPermission }) =>
      libraryPermission.check(),
    ),
    import('./gallerySavePermission').then(({ gallerySavePermission }) =>
      gallerySavePermission.check(),
    ),
  ])
}
