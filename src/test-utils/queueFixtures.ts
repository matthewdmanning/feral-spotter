/**
 * test-utils/queueFixtures.ts
 * One waiting entry of the saved upload queue for tests. A new required field
 * gets added here once.
 */

import type { QueuedSubmission } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'

export function queuedSubmission(
  patch: Partial<QueuedSubmission> = {},
): QueuedSubmission {
  return {
    id: 'sub',
    uid: 'u1',
    cacheId: 'row',
    submission: { location_type: 'device', time_type: 'device' },
    cats: [],
    boxes: {},
    photos: [],
    sharing: null,
    declines: null,
    status: 'waiting',
    attempts: 0,
    ...patch,
  }
}
