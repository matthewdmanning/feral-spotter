import {
  neighbourMode,
  offeredModes,
  shownMode,
} from '@/src/features/camera-control/lib/cameraModes'

describe('cameraModes', () => {
  it('offers every mode until the view has reported, so Night is not hidden early', () => {
    expect(offeredModes(null)).toEqual([
      null,
      'low_light',
      'distant_motion',
      'fine_detail',
      'night',
    ])
  })

  it('hides a mode the view left out, and always keeps Standard', () => {
    expect(
      offeredModes(['low_light', 'distant_motion', 'fine_detail']),
    ).toEqual([null, 'low_light', 'distant_motion', 'fine_detail'])
    expect(offeredModes([])).toEqual([null])
  })

  it('shows what ran when the stored mode cannot, and the stored mode otherwise', () => {
    const noNight = offeredModes(['low_light', 'distant_motion', 'fine_detail'])
    expect(shownMode('night', noNight, 'low_light')).toBe('low_light')
    expect(shownMode('night', noNight, null)).toBeNull()
    expect(shownMode('night', offeredModes(null), 'low_light')).toBe('night')
  })

  it('steps to the neighbour and stops at either end', () => {
    const offered = offeredModes(['low_light'])
    expect(neighbourMode(null, offered, 1)).toBe('low_light')
    expect(neighbourMode('low_light', offered, 1)).toBe('low_light')
    expect(neighbourMode(null, offered, -1)).toBeNull()
  })
})
