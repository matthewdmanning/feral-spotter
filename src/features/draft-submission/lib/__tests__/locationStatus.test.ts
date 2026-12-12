import { LOCATION_ACCURACY_THRESHOLD_M } from '@/src/core/location/location'
import { locationStatus } from '@/src/features/draft-submission/lib/status'
import { submissionCopy } from '@/src/shared/config/text'

const fix = { latitude: 34.68, longitude: -82.83, time_type: 'device' }

// One value drives the visible label, the spoken label and the picker. A
// branch that drifts in one of them makes a sighted and a screen-reader user
// hear different states, or offers the picker over a trusted fix.
it.each([
  [
    'no fix yet asks for a location',
    { ...fix, latitude: undefined, location_type: 'device' },
    'uncertain',
    submissionCopy.location.choose,
    true,
  ],
  [
    'a coarse fix asks for a location, even on a pin',
    { ...fix, accuracy: LOCATION_ACCURACY_THRESHOLD_M, location_type: 'pin' },
    'uncertain',
    submissionCopy.location.choose,
    true,
  ],
  [
    'a manual pin can be edited',
    { ...fix, location_type: 'pin' },
    'manual',
    submissionCopy.location.edit,
    true,
  ],
  [
    'a good Live fix is trusted and not editable',
    { ...fix, accuracy: 5, location_type: 'device' },
    'acquired',
    submissionCopy.location.label,
    false,
  ],
])('%s', (_, draft, status, label, editable) => {
  expect(locationStatus(draft)).toMatchObject({ status, label, editable })
})
