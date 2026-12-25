import {
  MAX_MIN_FRAMED_HALF_EXTENT,
  MAX_SCALE,
  MIN_HALF_EXTENT,
} from '@/src/features/annotate/config/boundingBoxFrame'
import { boxForTransform } from '@/src/shared/lib/geometry/cropProjection'

/**
 * #457: the box floor is fixed on screen, so framing a distant cat relies on
 * zoom. Catches a hitbox/inset bump or a MAX_SCALE cut that silently makes
 * small cats unframable again, and (#602) a box drawn at the maximum zoom
 * landing on the wrong part of the photo.
 */
describe('bounding-box frame tunables (#457)', () => {
  it('lets a fully zoomed-in box frame a small enough photo region', () => {
    expect(MIN_HALF_EXTENT / MAX_SCALE).toBeLessThanOrEqual(
      MAX_MIN_FRAMED_HALF_EXTENT,
    )
  })

  // At high zoom the frame covers a few image pixels and the pan is thousands
  // of dp, so a scale or offset slip lands on the wrong cat.
  it('maps a frame at the maximum zoom onto the image area under it', () => {
    // 1000x1000 canvas, 2000x1000 image: baseScale 0.5, 250dp letterbox.
    // Image px (1500, 250) sits at (750, 375) on screen at identity, so
    // centering it at zoom pans by (-250, +125) times the zoom.
    const box = boxForTransform(
      {
        scale: MAX_SCALE,
        translateX: -250 * MAX_SCALE,
        translateY: 125 * MAX_SCALE,
        boxHalfWidth: MIN_HALF_EXTENT,
        boxHalfHeight: MIN_HALF_EXTENT,
      },
      {
        canvasWidth: 1000,
        canvasHeight: 1000,
        imgNaturalWidth: 2000,
        imgNaturalHeight: 1000,
      },
    )
    const half = MIN_HALF_EXTENT / MAX_SCALE / 0.5
    expect(box.lowerLeftX).toBeCloseTo((1500 - half) / 2000, 6)
    expect(box.upperRightX).toBeCloseTo((1500 + half) / 2000, 6)
    expect(box.upperRightY).toBeCloseTo((250 - half) / 1000, 6)
    expect(box.lowerLeftY).toBeCloseTo((250 + half) / 1000, 6)
  })
})
