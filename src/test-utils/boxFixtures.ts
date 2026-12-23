/**
 * test-utils/boxFixtures.ts
 * One bounding box for tests that don't care where it sits.
 */

import type { BoundingBox } from '@/src/shared/types'

export function boundingBox(patch: Partial<BoundingBox> = {}): BoundingBox {
  return {
    id: 'box-1',
    cat_id: 'cat-1',
    photo_local_id: 'photo-1',
    lowerLeftX: 0.1,
    lowerLeftY: 0.9,
    upperRightX: 0.8,
    upperRightY: 0.2,
    ...patch,
  }
}
