import {
  neighbourMode,
  offeredModes,
  sameReport,
  shownMode,
  swipeStep,
} from '@/src/features/camera-control/lib/cameraModes'

describe('cameraModes', () => {
  it('offers every mode but Night until the view has reported, so Night is not shown and then taken away', () => {
    expect(offeredModes(null)).toEqual([
      null,
      'low_light',
      'distant_motion',
      'fine_detail',
    ])
  })

  it('keeps Night in the first layout when it is the chosen mode', () => {
    expect(offeredModes(null, true)).toContain('night')
  })

  it('offers Night once the view reports it', () => {
    expect(offeredModes(['night'])).toEqual([null, 'night'])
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
    expect(shownMode('night', offeredModes(null, true), 'low_light')).toBe(
      'night',
    )
  })

  it('steps to the neighbour and stops at either end', () => {
    const offered = offeredModes(['low_light'])
    expect(neighbourMode(null, offered, 1)).toBe('low_light')
    expect(neighbourMode('low_light', offered, 1)).toBe('low_light')
    expect(neighbourMode(null, offered, -1)).toBeNull()
  })

  it('treats reports with the same conditions as equal, so the strip is not rebuilt', () => {
    expect(sameReport(['low_light'], ['low_light'])).toBe(true)
    expect(sameReport(['low_light'], ['night'])).toBe(false)
    expect(sameReport(null, [])).toBe(false)
    expect(sameReport(null, null)).toBe(true)
  })

  describe('swipeStep', () => {
    it('steps to the next mode on a drag left and the previous on a drag right', () => {
      expect(swipeStep(-80)).toBe(1)
      expect(swipeStep(80)).toBe(-1)
    })

    it('ignores a drag shorter than 64dp, and counts one of exactly 64dp', () => {
      expect(swipeStep(-63)).toBeNull()
      expect(swipeStep(63)).toBeNull()
      expect(swipeStep(0)).toBeNull()
      expect(swipeStep(-64)).toBe(1)
      expect(swipeStep(64)).toBe(-1)
    })
  })
})
