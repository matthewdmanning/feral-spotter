/**
 * features/draft-submission/lib/status.ts
 * Which of a draft's location and time need the user's attention, for the
 * warning icons on Sighting Details.
 */

import { LOCATION_ACCURACY_THRESHOLD_M } from '@/src/core/location/location'
import { submissionCopy } from '@/src/shared/config/text'

/** The draft fields these rules read. */
interface DraftLocationAndTime {
  latitude?: number
  longitude?: number
  accuracy?: number | null
  time_source: string
  manual_time?: string
}

export interface DraftWarnings {
  /** No fix yet, or a fix too coarse to trust: the map picker is offered. */
  location: boolean
  /** A manual-time draft (no usable EXIF time) whose time is not set yet. */
  time: boolean
}

export function draftWarnings(draft: DraftLocationAndTime): DraftWarnings {
  const hasFix = draft.latitude != null && draft.longitude != null
  const hasLowAccuracy =
    draft.accuracy != null && draft.accuracy >= LOCATION_ACCURACY_THRESHOLD_M
  return {
    location: !hasFix || hasLowAccuracy,
    time: draft.time_source === 'manual' && !draft.manual_time,
  }
}

/**
 * The location status row: one value feeds its visible label, its spoken
 * label and its icon, so sighted and screen-reader users hear one state.
 * An uncertain fix wins over a manual pin; only those two open the picker
 * (a good Live fix is trusted, ADR 0002).
 */
export type LocationStatus = 'uncertain' | 'manual' | 'acquired'

export interface LocationStatusView {
  status: LocationStatus
  label: string
  accessibilityLabel: string
  /** The map picker opens from the row. */
  editable: boolean
}

export function locationStatus(
  draft: DraftLocationAndTime & { location_source: string },
): LocationStatusView {
  const copy = submissionCopy.location
  if (draftWarnings(draft).location)
    return {
      status: 'uncertain',
      label: copy.enter,
      accessibilityLabel: copy.accuracyUncertainAccessibility,
      editable: true,
    }
  if (draft.location_source === 'pin')
    return {
      status: 'manual',
      label: copy.edit,
      accessibilityLabel: copy.manualAccessibility,
      editable: true,
    }
  return {
    status: 'acquired',
    label: copy.label,
    accessibilityLabel: copy.acquiredAccessibility,
    editable: false,
  }
}
