/**
 * features/permissions/lib/locationPermission.ts
 * Location permission gate (expo-location) (#358). isUsable is the single
 * source of truth for "is this location grant good enough" -- both
 * consent/index.tsx and lib/location.ts's startLocationCapture call this one
 * function, closing a real drift where startLocationCapture's own inline
 * check didn't replicate consent's Android-accuracy gating (a Fine grant
 * later downgraded to Approximate in system Settings would have gone
 * unnoticed by startLocationCapture even though consent's logic considers it
 * unusable).
 */
import * as Location from 'expo-location'
import { Platform } from 'react-native'
import {
  permissionOwner,
  permissionStatus,
  recordPermission,
} from './permissionHistory'
import type { PermissionGate } from '@/src/features/permissions/lib/types'

// expo-location's `granted` alone isn't enough on Android: choosing
// "Approximate" still resolves granted === true, just with
// `android.accuracy === 'coarse'` — that must gate the same way
// Approximate reading as BLOCKED did under react-native-permissions (#66),
// since a Submission needs a Live fix accurate enough to be usable.
// `ios.accuracy === 'reduced'` intentionally does NOT gate — it didn't
// under the old LIMITED status either, and reduced iOS access is a real,
// working state, unlike Android's coarse-only grant.
export function isUsable(
  response: Location.LocationPermissionResponse,
): boolean {
  return (
    response.granted &&
    !(Platform.OS === 'android' && response.android?.accuracy !== 'fine')
  )
}

function observe(
  uid: string | null,
  response: Awaited<ReturnType<typeof Location.getForegroundPermissionsAsync>>,
  source?: 'request',
): boolean {
  const usable = isUsable(response)
  recordPermission(
    uid,
    'device_location',
    permissionStatus(
      response.status,
      response.android?.accuracy ?? response.ios?.accuracy ?? 'unknown',
      response.ios?.scope ?? 'unknown-scope',
      response.canAskAgain ? 'askable' : 'blocked',
    ),
    response.granted ?? usable,
    source,
  )
  return usable
}

export const locationPermission: PermissionGate = {
  async check() {
    const uid = permissionOwner()
    return observe(uid, await Location.getForegroundPermissionsAsync())
  },
  async request() {
    const uid = permissionOwner()
    if (observe(uid, await Location.getForegroundPermissionsAsync()))
      return true
    return observe(
      uid,
      await Location.requestForegroundPermissionsAsync(),
      'request',
    )
  },
}
