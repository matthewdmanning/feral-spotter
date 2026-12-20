/**
 * shared/utils/catCountLabel.ts
 * A Sighting's or spot's cat count, as a card or map pin names it. History
 * and shared Sightings use this one label, so the same count reads the same.
 */

import { commonCopy, formatCount } from '@/src/shared/config/text'

export function catCountLabel(catCount: number): string {
  return catCount === 0
    ? commonCopy.noCatsCount
    : formatCount(commonCopy.catsCount, catCount)
}
