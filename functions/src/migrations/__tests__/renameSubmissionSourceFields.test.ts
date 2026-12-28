/**
 * #623 migration. A wrong rename silently corrupts every stored Sighting,
 * so check the cases a real bucket holds.
 */
import { renameSubmissionSourceFields } from '../renameSubmissionSourceFields'

const rename = (metadata: unknown) =>
  renameSubmissionSourceFields(JSON.stringify(metadata))

it('renames the Submission fields and leaves photo time sources alone', () => {
  const photoTimes = [{ path: 'p', time_source: 'capture', time: 't' }]
  expect(
    JSON.parse(
      rename({
        submission: {
          location_type: 'pin',
          time_type: 'manual',
          manual_time: 'm',
        },
        photo_times: photoTimes,
      }) ?? 'null',
    ),
  ).toEqual({
    submission: {
      location_source: 'pin',
      time_source: 'manual',
      manual_time: 'm',
    },
    photo_times: photoTimes,
  })
})

it('keeps a value already under the new name and skips files with nothing to do', () => {
  expect(
    JSON.parse(
      rename({
        submission: { location_type: 'old', location_source: 'device' },
      }) ?? 'null',
    ),
  ).toEqual({ submission: { location_source: 'device' } })
  expect(rename({ submission: { location_source: 'device' } })).toBeNull()
  expect(renameSubmissionSourceFields('not json')).toBeNull()
  expect(rename({ cats: [] })).toBeNull()
})
