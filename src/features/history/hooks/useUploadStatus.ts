/**
 * features/history/hooks/useUploadStatus.ts
 * The lines a Sighting still in the upload queue shows (#581): how far it is,
 * and why it is waiting. Undefined once it has been sent.
 */

import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import {
  formatCopy,
  historyCopy,
  submissionCopy,
} from '@/src/shared/config/text'

export function useUploadStatus(cacheId: string): string[] | undefined {
  const queued = useSubmittedQueueStore((s) =>
    s.entries.find((e) => e.cacheId === cacheId),
  )
  if (!queued) return undefined
  const progress = formatCopy(historyCopy.upload.progress, {
    uploaded: queued.photos.filter((p) => p.uploaded).length,
    total: queued.photos.length,
  })
  if (queued.status !== 'failed') return [progress]
  const refused =
    queued.refusal && submissionCopy.alerts.uploadRefused[queued.refusal]
  return [progress, refused || historyCopy.upload.retry]
}
