/**
 * The upload queue under lib/upload/draftUploads.ts. App code calls the
 * draft-level facade there; this file knows nothing about drafts or stores.
 * Updates a photo's uploaded/progress/cloud_storage_* fields through the
 * supplied updatePhoto. Failures are logged and leave `uploaded: false`.
 *
 * Uploads are queued rather than started immediately. A burst calls this once
 * per frame, and an uncapped fan-out puts every frame's upload in competition
 * with the capture path and with each other on a slow connection.
 *
 * A failed upload is not retried on its own; the facade re-queues it. A
 * photo already queued or in flight is never queued twice.
 */
import { captureHandledError } from '@/src/shared/analytics/analytics'
import { create } from 'zustand'
import { uploadSubmissionPhoto } from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { reservePhotoSlot } from '@/src/features/draft-submission/lib/upload/photoSlotQueue'
import {
  releaseCapturedPhotoFile,
  retainCapturedPhotoFile,
} from '@/src/features/draft-submission/lib/capturedPhotoFiles'
import type { PhotoUploadResponse, SubmissionPhoto } from '@/src/shared/types'
import { photoFileProblem } from '@/src/features/draft-submission/lib/upload/photoFileProblem'
import { UploadAdmissionError } from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import { LogBox } from 'react-native'

// Keeps the failure in Metro's console for debugging without popping an
// on-screen LogBox notification for every failed background upload — the
// photo's own `uploaded: false` status already surfaces the failure in the UI.
LogBox.ignoreLogs(['[uploadNewPhoto]'])

/**
 * Two at a time: enough to keep the connection busy while one upload is
 * negotiating, few enough that a burst cannot starve the capture path.
 *
 * ponytail: a fixed cap, not adaptive — raise it or drive it from NetInfo if
 * upload throughput on a good connection turns out to be the complaint.
 */
const MAX_CONCURRENT_UPLOADS = 2

/**
 * Storage reports progress every chunk. Writing each one into the store means
 * one re-render per chunk per in-flight photo, which lands on the UI thread
 * while the camera is still working. One update per 250ms per photo is enough
 * for a progress bar to look continuous.
 */
const PROGRESS_UPDATE_INTERVAL_MS = 250

/** One upload, queued or in flight. A cancelled one writes no result. */
interface Job {
  submissionId: string
  cancelled: boolean
}

const queued: {
  localId: string
  run: () => Promise<void>
  releaseSlot: () => void
}[] = []
// Queued or in flight, by local_id: the guard against double-queuing.
const pending = new Map<string, Job>()
let activeUploadCount = 0

/**
 * Queued or in-flight uploads, published each time one ends or is dropped.
 * Subscribe to wait for the queue; `pending` stays the guard.
 */
export const useUploadQueueStore = create<{ pendingCount: number }>(() => ({
  pendingCount: 0,
}))

/** True while this photo's upload is queued or in flight. */
export function isUploadPending(localId: string): boolean {
  return pending.has(localId)
}

function notifyQueueChange(): void {
  useUploadQueueStore.setState({ pendingCount: pending.size })
}

function startNextUpload(): void {
  // ponytail: waiting replacements share the cap; skip blocked slots if churn hurts throughput.
  if (activeUploadCount >= MAX_CONCURRENT_UPLOADS) return
  const next = queued.shift()
  if (!next) return

  activeUploadCount += 1
  void next.run().finally(() => {
    activeUploadCount -= 1
    pending.delete(next.localId)
    startNextUpload()
    notifyQueueChange()
  })
}

export function uploadNewPhoto(
  photo: SubmissionPhoto,
  uid: string,
  submissionId: string,
  updatePhoto: (localId: string, patch: Partial<SubmissionPhoto>) => void,
  onStale?: (result?: PhotoUploadResponse) => Promise<void> | void,
): void {
  if (pending.has(photo.local_id)) return
  const job: Job = { submissionId, cancelled: false }
  pending.set(photo.local_id, job)
  const slotReservation = reservePhotoSlot(
    `${uid}/${submissionId}/${photo.upload_slot ?? photo.local_id}`,
  )
  const isCurrent = () => !job.cancelled
  queued.push({
    localId: photo.local_id,
    releaseSlot: slotReservation.release,
    run: async () => {
      if (!slotReservation.ready) await slotReservation.wait
      if (!isCurrent()) {
        slotReservation.release()
        return
      }
      let lastProgressAt = 0
      const localFiles = [photo.uri, photo.raw_uri].filter(
        (uri): uri is string => uri != null,
      )
      localFiles.forEach((uri) => retainCapturedPhotoFile(uri))
      try {
        const result = await uploadSubmissionPhoto(
          photo,
          uid,
          submissionId,
          (percent) => {
            const now = Date.now()
            if (!isCurrent()) return
            if (now - lastProgressAt < PROGRESS_UPDATE_INTERVAL_MS) return
            lastProgressAt = now
            updatePhoto(photo.local_id, { upload_progress: percent })
          },
        )
        if (!isCurrent()) {
          await onStale?.(result)
          return
        }
        const {
          cloud_storage_path,
          cloud_storage_url,
          raw_cloud_storage_path,
          raw_cloud_storage_url,
        } = result
        updatePhoto(photo.local_id, {
          uploaded: true,
          upload_progress: 100,
          cloud_storage_path,
          cloud_storage_url,
          raw_cloud_storage_path,
          raw_cloud_storage_url,
          upload_refusal: undefined,
        })
      } catch (error) {
        if (!isCurrent()) {
          await onStale?.()
          return
        }
        // LOGIC-5: keep the reason, the server's or the file's own, so the
        // Sightings screen can say why.
        // An earlier attempt's reason must not explain a different failure.
        const reason =
          error instanceof UploadAdmissionError
            ? error.reason
            : photoFileProblem(photo)
        if (reason || photo.upload_refusal)
          updatePhoto(photo.local_id, { upload_refusal: reason })
        console.error('[uploadNewPhoto]', photo.local_id, error)
        captureHandledError('[uploadNewPhoto]')
        captureHandledError(
          '[uploadNewPhoto]',
          error instanceof UploadAdmissionError
            ? {
                upload_refusal: error.reason ?? null,
                upload_refusal_status: error.status,
              }
            : undefined,
        )
      } finally {
        localFiles.forEach((uri) => releaseCapturedPhotoFile(uri))
        slotReservation.release()
      }
    },
  })
  startNextUpload()
}

/** Drops a not-yet-started upload from the queue. */
function unqueue(localId: string): void {
  const index = queued.findIndex((item) => item.localId === localId)
  if (index < 0) return
  queued[index].releaseSlot()
  queued.splice(index, 1)
  pending.delete(localId)
}

/**
 * Drops one photo's queued upload, or detaches it if in flight, so a
 * removed photo's result never reaches the store.
 */
export function cancelPhotoUpload(localId: string): void {
  const job = pending.get(localId)
  if (!job) return
  job.cancelled = true
  unqueue(localId)
  notifyQueueChange()
}

/**
 * Drops a Submission's queued uploads and detaches its in-flight ones, or
 * every Submission's when none is named. Called when a draft is torn down,
 * so its uploads stop competing with the next one and never write into it.
 * An in-flight Storage transfer still finishes; its stale handler or the
 * scheduled sweep removes the orphan object.
 */
export function cancelQueuedUploads(submissionId?: string): void {
  for (const [localId, job] of [...pending]) {
    if (submissionId !== undefined && job.submissionId !== submissionId)
      continue
    job.cancelled = true
    unqueue(localId)
  }
  notifyQueueChange()
}

/**
 * Drops a Submission's not-yet-started uploads without cancelling the ones
 * in flight: the saved queue takes over, and queues them again from its own
 * copies of the files.
 */
export function dropQueuedUploads(submissionId: string): void {
  for (const [localId, job] of [...pending]) {
    if (job.submissionId === submissionId) unqueue(localId)
  }
  notifyQueueChange()
}
