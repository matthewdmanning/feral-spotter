/**
 * test-utils/sightingFixtures.ts
 * One saved Sighting row for tests: sent by default, with a device location
 * and time, and the given number of default cats.
 */

import type { SpotCoordinates } from '@/src/features/history/lib/history'
import type { SubmissionCacheFile } from '@/src/shared/lib/submissionCache'
import { observedCat } from '@/src/test-utils/catFixtures'

export function sighting(
  id: string,
  created_at: string,
  at: SpotCoordinates | null,
  catCount: number,
  extra: Partial<SubmissionCacheFile> = {},
): SubmissionCacheFile {
  return {
    id,
    created_at,
    updated_at: created_at,
    status: 'Submitted',
    metadata: {
      location_method: 'device',
      time_method: 'device',
      ...(at ?? {}),
    },
    cats: Array.from({ length: catCount }, (_, i) =>
      observedCat({ local_id: `${id}-c${i}` }),
    ),
    ...extra,
  }
}
