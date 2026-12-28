/**
 * features/draft-submission/screens/location-picker/usePinCenter.ts
 * Where the picker map opens, and whether the point under its pin is real.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import type { Coordinates } from 'expo-maps'
import * as Location from 'expo-location'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useCallback, useEffect, useRef, useState } from 'react'

// Opened before any fix exists, so it must never start on null island (0,0).
// Falls back to the study area (matches the dev GPS stub).
const DEFAULT_REGION: Required<Coordinates> = {
  latitude: 34.6834,
  longitude: -82.8374,
}
export const DEFAULT_ZOOM = 15

// The default region and a searched place are points the user did not put the
// pin on. A centre within this many degrees of one (about 1 m) still counts
// as that point.
const PLACEHOLDER_TOLERANCE_DEG = 1e-5

// The native camera ignores a position equal to the last one it was given, so
// a repeated search differs by a zoom too small to see.
const ZOOM_NUDGE = 0.001

function isSamePoint(a: Required<Coordinates>, b: Required<Coordinates>) {
  return (
    Math.abs(a.latitude - b.latitude) < PLACEHOLDER_TOLERANCE_DEG &&
    Math.abs(a.longitude - b.longitude) < PLACEHOLDER_TOLERANCE_DEG
  )
}

// A reopened manual pin wins; otherwise seed from the last-known device
// position → default region (ADR 0002). The photo-EXIF seed applies only to
// the library-upload path, which is deferred. null means no real position:
// the map opens on the placeholder.
async function resolveSeedRegion(): Promise<Required<Coordinates> | null> {
  try {
    const last = await Location.getLastKnownPositionAsync()
    if (last) {
      return {
        latitude: last.coords.latitude,
        longitude: last.coords.longitude,
      }
    }
  } catch {
    captureHandledError('[usePinCenter] last position')
    // fall through to the default region
  }
  return null
}

export interface PinCenter {
  /** Where the map camera was last sent. */
  camera: { coordinates: Required<Coordinates>; zoom: number }
  /** False while the pin sits on a point the user did not choose. */
  centerKnown: boolean
  /** True once a search has moved the map. */
  searched: boolean
  handleCameraMove: (event: { coordinates: Coordinates }) => void
  /** The point under the pin now. */
  currentCenter: () => Required<Coordinates>
  /**
   * Sends the map to a searched place. The user still moves the pin before it
   * can be saved: Google's terms limit keeping its coordinates to 30 days.
   * https://cloud.google.com/maps-platform/terms/maps-service-terms
   */
  moveTo: (point: Required<Coordinates>) => void
}

export function usePinCenter(): PinCenter {
  const submission = useSubmissionStore((s) => s.submission)
  const existingPin =
    submission.location_source === 'pin' &&
    submission.latitude != null &&
    submission.longitude != null
      ? {
          latitude: submission.latitude,
          longitude: submission.longitude,
        }
      : null
  const [camera, setCamera] = useState(() => ({
    coordinates: existingPin ?? DEFAULT_REGION,
    zoom: DEFAULT_ZOOM,
  }))
  // Latest map centre, updated as the user drags. A ref (not state) so every
  // camera move doesn't re-render the map.
  const centerRef = useRef<Required<Coordinates>>(camera.coordinates)
  const unchosen = useRef<Required<Coordinates>>(DEFAULT_REGION)
  const [searched, setSearched] = useState(false)
  const seededFromExistingPin = existingPin !== null
  // Set location stays off while the pin sits on the placeholder: saving it
  // would record the study area as where this Sighting happened.
  const [centerKnown, setCenterKnown] = useState(() => existingPin !== null)
  const moved = useRef(false)

  useEffect(() => {
    if (seededFromExistingPin) {
      return
    }
    let active = true
    resolveSeedRegion().then((region) => {
      // A drag that beat the seed wins: re-centring would throw it away.
      if (!active || !region || moved.current) return
      setCamera({ coordinates: region, zoom: DEFAULT_ZOOM })
      centerRef.current = region
      setCenterKnown(true)
    })
    return () => {
      active = false
    }
  }, [seededFromExistingPin])

  const handleCameraMove = useCallback(
    (event: { coordinates: Coordinates }) => {
      const { latitude, longitude } = event.coordinates
      if (latitude == null || longitude == null) return
      const center = { latitude, longitude }
      centerRef.current = center
      if (isSamePoint(center, unchosen.current)) return
      moved.current = true
      setCenterKnown(true)
    },
    [],
  )

  const currentCenter = useCallback(() => centerRef.current, [])

  const moveTo = useCallback((point: Required<Coordinates>) => {
    // A late last-known position must not pull the map off the search.
    moved.current = true
    unchosen.current = point
    centerRef.current = point
    setCamera((last) => ({
      coordinates: point,
      zoom:
        last.zoom === DEFAULT_ZOOM ? DEFAULT_ZOOM + ZOOM_NUDGE : DEFAULT_ZOOM,
    }))
    setCenterKnown(false)
    setSearched(true)
  }, [])

  return {
    camera,
    centerKnown,
    searched,
    handleCameraMove,
    currentCenter,
    moveTo,
  }
}
