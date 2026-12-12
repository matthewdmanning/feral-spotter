import {
  CAPTURE_PRIORITY_SETTINGS,
  capturePriorityOf,
  type CapturePriority,
} from '@/src/features/settings/config/capturePriority'

// The stored pair and the shown option must round-trip, or the control
// shows one priority while the camera uses another.
it.each(Object.keys(CAPTURE_PRIORITY_SETTINGS) as CapturePriority[])(
  'the stored pair for %s reads back as %s',
  (priority) => {
    expect(capturePriorityOf(CAPTURE_PRIORITY_SETTINGS[priority])).toBe(
      priority,
    )
  },
)

it('max detail off reads as Speed whatever the motion flag says', () => {
  expect(
    capturePriorityOf({
      camera_max_detail: false,
      camera_motion_priority: false,
    }),
  ).toBe('speed')
})
