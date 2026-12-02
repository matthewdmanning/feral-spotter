/**
 * features/permissions/lib/gallerySavePermission.ts
 * Gallery-save (add-only) permission gate (expo-media-library), for
 * useCameraCapture's "keep captured photos on device" path (#358).
 * writeOnly (true) requests add-only access, matching app.json's
 * savePhotosPermission config — unlike a full read request, it has no
 * Android 14+ "Select photos" partial-access flow to surface (#140), since
 * this path never reads the library.
 */
import {
  getPermissionsAsync,
  PermissionStatus,
  requestPermissionsAsync,
  type PermissionResponse,
} from 'expo-media-library'
import {
  permissionOwner,
  permissionStatus,
  recordPermission,
} from './permissionHistory'
import type { PermissionGate } from '@/src/features/permissions/lib/types'

export function isUsable(response: PermissionResponse): boolean {
  return response.status === PermissionStatus.GRANTED
}

function observe(
  uid: string | null,
  response: Awaited<ReturnType<typeof getPermissionsAsync>>,
  source?: 'request',
): boolean {
  const usable = isUsable(response)
  recordPermission(
    uid,
    'device_gallery_save',
    permissionStatus(
      response.status,
      response.canAskAgain ? 'askable' : 'blocked',
    ),
    response.granted ?? usable,
    source,
  )
  return usable
}

export const gallerySavePermission: PermissionGate = {
  async check() {
    const uid = permissionOwner()
    return observe(uid, await getPermissionsAsync(true))
  },
  async request() {
    const uid = permissionOwner()
    if (observe(uid, await getPermissionsAsync(true))) return true
    return observe(uid, await requestPermissionsAsync(true), 'request')
  },
}
