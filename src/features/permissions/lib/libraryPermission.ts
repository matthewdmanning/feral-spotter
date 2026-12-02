/**
 * features/permissions/lib/libraryPermission.ts
 * Photo-library read permission gate (expo-image-picker), for
 * useLibraryPhotoPicker's check-then-request flow (#358).
 */
import * as ImagePicker from 'expo-image-picker'
import {
  permissionOwner,
  permissionStatus,
  recordPermission,
} from './permissionHistory'
import type { PermissionGate } from '@/src/features/permissions/lib/types'

// Yes means yes, not merely absence of no (#249, extending the camera/location
// pattern from #66/#237/#243): a decline inside launchImageLibraryAsync() and
// backing out of the picker without choosing anything both resolve as
// `{ canceled: true }` — indistinguishable unless permission is checked
// explicitly first. `limited` (iOS "Select Photos") counts as a valid yes.
export function isUsable(
  response: ImagePicker.MediaLibraryPermissionResponse,
): boolean {
  return (
    response.status === ImagePicker.PermissionStatus.GRANTED ||
    response.accessPrivileges === 'limited'
  )
}

function observe(
  uid: string | null,
  response: Awaited<
    ReturnType<typeof ImagePicker.getMediaLibraryPermissionsAsync>
  >,
  source?: 'request',
): boolean {
  const usable = isUsable(response)
  recordPermission(
    uid,
    'device_photo_library',
    permissionStatus(
      response.status,
      response.accessPrivileges ?? 'unknown',
      response.canAskAgain ? 'askable' : 'blocked',
    ),
    response.granted ?? usable,
    source,
  )
  return usable
}

export const libraryPermission: PermissionGate = {
  async check() {
    const uid = permissionOwner()
    return observe(uid, await ImagePicker.getMediaLibraryPermissionsAsync())
  },
  async request() {
    const uid = permissionOwner()
    if (observe(uid, await ImagePicker.getMediaLibraryPermissionsAsync()))
      return true
    return observe(
      uid,
      await ImagePicker.requestMediaLibraryPermissionsAsync(),
      'request',
    )
  },
}
