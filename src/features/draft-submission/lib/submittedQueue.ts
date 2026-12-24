/**
 * lib/submittedQueue.ts
 * Sends the saved queue of submitted Sightings (#590, ADR-0013), oldest
 * first, one at a time: upload its missing photos, then its metadata.json.
 * A failure keeps everything and is retried with a growing delay. Only the
 * entry's own account sends it.
 */

import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  hydrateSubmittedQueue,
  persistSubmittedQueue,
  useSubmittedQueueStore,
  type QueuedSubmission,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { fireAnalyticsEvent } from '@/src/features/draft-submission/lib/analytics'
import { toCachedPhoto } from '@/src/features/draft-submission/lib/payload'
import { deleteQueuedFiles } from '@/src/features/draft-submission/lib/queueFiles'
import {
  MissingPhotoObjectsError,
  isFullyUploaded,
  sendQueuedSubmission,
} from '@/src/features/draft-submission/lib/send'
import {
  cleanupStaleUpload,
  recordUpload,
} from '@/src/features/draft-submission/lib/upload/draftUploads'
import {
  UploadAdmissionError,
  hasOpenUploadGrant,
} from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import {
  cancelQueuedUploads,
  isUploadPending,
  uploadNewPhoto,
  useUploadQueueStore,
} from '@/src/features/draft-submission/lib/upload/uploadNewPhoto'
import { EVENTS, reportError } from '@/src/shared/analytics/analytics'
import {
  MAX_QUEUED_UPLOAD_GRANTS,
  SUBMITTED_RETRY,
} from '@/src/shared/config/constants'
import { getPendingDeletion } from '@/src/shared/lib/pendingDeletion'
import {
  deleteSubmissionCache,
  getSubmissionCache,
  transitionSubmission,
} from '@/src/shared/lib/submissionCache'

// Accounts whose Sightings must not be sent right now (Delete My Data).
const held = new Set<string>()
let running: Promise<void> | null = null
let again = false
let againNow = false
let retryTimer: ReturnType<typeof setTimeout> | undefined

const findEntry = (id: string) =>
  useSubmittedQueueStore.getState().entries.find((e) => e.id === id)

/** Only the signed-in owner, and never an account being deleted. */
function canSend(entry: QueuedSubmission): boolean {
  return (
    useAuthStore.getState().user?.uid === entry.uid &&
    !held.has(entry.uid) &&
    getPendingDeletion()?.uid !== entry.uid
  )
}

/**
 * A failed entry keeps its upload grant until it expires. Starting ever more
 * entries would use up the server's open grants, and it would then refuse the
 * current draft. The entry waits for a pass where an earlier one was sent or
 * its grant ran out; that one's retry timer brings the pass.
 */
function mustWaitForGrant(entry: QueuedSubmission): boolean {
  if (hasOpenUploadGrant(entry.id)) return false
  const holding = useSubmittedQueueStore
    .getState()
    .entries.filter((e) => e.uid === entry.uid && hasOpenUploadGrant(e.id))
  return holding.length >= MAX_QUEUED_UPLOAD_GRANTS
}

/** True while a metadata.json of this account is being written. */
export function isSubmittedQueueSending(uid: string): boolean {
  return useSubmittedQueueStore
    .getState()
    .entries.some((e) => e.uid === uid && e.status === 'sending')
}

/** Stops sending an account's entries until the returned function is called. */
export function holdSubmittedQueue(uid: string): () => void {
  held.add(uid)
  return () => {
    held.delete(uid)
    void processSubmittedQueue()
  }
}

async function dropEntry(entry: QueuedSubmission): Promise<void> {
  useSubmittedQueueStore.getState().remove(entry.id)
  await persistSubmittedQueue()
  deleteQueuedFiles(entry.id)
}

/**
 * Removes an account's entries and files, unsent ones included: the user
 * deleted their account or their data. With no uid, removes every entry.
 */
export async function purgeSubmittedQueueOf(uid?: string): Promise<void> {
  await hydrateSubmittedQueue()
  const { entries } = useSubmittedQueueStore.getState()
  for (const entry of uid === undefined
    ? entries
    : entries.filter((e) => e.uid === uid)) {
    cancelQueuedUploads(entry.id)
    await dropEntry(entry)
  }
}

/** Resolves once every photo is up, or none of the entry's uploads is left. */
function whenUploadsStop(id: string): Promise<void> {
  return new Promise((resolve) => {
    let done = false
    const unsubscribe: (() => void)[] = []
    const check = () => {
      const entry = findEntry(id)
      const uploading =
        entry &&
        !entry.photos.every(isFullyUploaded) &&
        entry.photos.some((p) => isUploadPending(p.local_id))
      if (done || uploading) return
      done = true
      unsubscribe.forEach((stop) => stop())
      resolve()
    }
    unsubscribe.push(
      useSubmittedQueueStore.subscribe(check),
      useUploadQueueStore.subscribe(check),
    )
    check()
  })
}

async function uploadPhotos(entry: QueuedSubmission): Promise<void> {
  for (const photo of entry.photos) {
    if (isFullyUploaded(photo)) continue
    uploadNewPhoto(photo, entry.uid, entry.id, recordUpload, (result) =>
      cleanupStaleUpload(photo, entry.uid, entry.id, result),
    )
  }
  await whenUploadsStop(entry.id)
}

/** The row moves first, so a screen told of the change reads the new row. */
async function markFailed(
  entry: QueuedSubmission,
  refusal: string | undefined,
): Promise<void> {
  const attempts = entry.attempts + 1
  const row = await transitionSubmission(entry.cacheId, 'Failed')
  if (row && attempts === 1) {
    fireAnalyticsEvent(EVENTS.SUBMISSION_FAILED, row)
  }
  const delay = Math.min(
    SUBMITTED_RETRY.baseMs * 2 ** (attempts - 1),
    SUBMITTED_RETRY.maxMs,
  )
  useSubmittedQueueStore.getState().update(entry.id, {
    status: 'failed',
    attempts,
    refusal,
    nextAttemptAt: Date.now() + delay,
  })
  await persistSubmittedQueue()
}

async function fail(
  entry: QueuedSubmission,
  refusal: string | undefined,
): Promise<void> {
  // #537: the user deleted this Sighting's data, on this or another device.
  if (refusal === 'submission_deleted') {
    await deleteSubmissionCache(entry.cacheId)
    await dropEntry(entry)
    return
  }
  await markFailed(entry, refusal)
}

async function complete(entry: QueuedSubmission): Promise<void> {
  // The row keeps the cloud copies: the files are about to go.
  const row = await transitionSubmission(entry.cacheId, 'Submitted', {
    photos: entry.photos.map(toCachedPhoto),
    cloud_submission_id: entry.id,
  })
  if (row) fireAnalyticsEvent(EVENTS.SUBMISSION_SUBMITTED, row)
  await dropEntry(entry)
}

/** Photos the bucket lost go back to not-uploaded. */
function resetUploads(localIds: string[]): void {
  for (const localId of localIds) {
    recordUpload(localId, {
      uploaded: false,
      upload_progress: 0,
      cloud_storage_path: undefined,
      cloud_storage_url: undefined,
      raw_cloud_storage_path: undefined,
      raw_cloud_storage_url: undefined,
    })
  }
}

async function sendEntry(queued: QueuedSubmission): Promise<void> {
  const { id } = queued
  try {
    // Sent already, and the app died before the entry was removed.
    if ((await getSubmissionCache(queued.cacheId))?.status === 'Submitted') {
      await dropEntry(queued)
      return
    }
    await transitionSubmission(queued.cacheId, 'Sending')
    useSubmittedQueueStore.getState().update(id, { status: 'uploading' })
    await uploadPhotos(queued)

    const entry = findEntry(id)
    if (!entry) return
    if (!canSend(entry)) {
      useSubmittedQueueStore.getState().update(id, { status: 'waiting' })
      return
    }
    if (!entry.photos.every(isFullyUploaded)) {
      await fail(
        entry,
        entry.photos.find((p) => !isFullyUploaded(p) && p.upload_refusal)
          ?.upload_refusal,
      )
      return
    }
    useSubmittedQueueStore.getState().update(id, { status: 'sending' })
    await sendQueuedSubmission(entry)
    const sent = findEntry(id)
    if (sent) await complete(sent)
  } catch (error) {
    const entry = findEntry(id)
    if (!entry) return
    if (error instanceof MissingPhotoObjectsError) resetUploads(error.localIds)
    reportError('[submittedQueue] send', error)
    await fail(
      entry,
      error instanceof UploadAdmissionError ? error.reason : undefined,
    )
  }
}

function scheduleRetry(): void {
  clearTimeout(retryTimer)
  const times = useSubmittedQueueStore
    .getState()
    .entries.filter(canSend)
    .flatMap((e) => (e.nextAttemptAt == null ? [] : [e.nextAttemptAt]))
  if (times.length === 0) return
  retryTimer = setTimeout(
    () => void processSubmittedQueue(),
    Math.max(0, Math.min(...times) - Date.now()),
  )
}

async function runPasses(retryNow: boolean): Promise<void> {
  try {
    await hydrateSubmittedQueue()
    let now = retryNow
    do {
      again = false
      now ||= againNow
      againNow = false
      const ids = useSubmittedQueueStore.getState().entries.map((e) => e.id)
      for (const id of ids) {
        const entry = findEntry(id)
        if (!entry || !canSend(entry)) continue
        if (!now && (entry.nextAttemptAt ?? 0) > Date.now()) continue
        if (mustWaitForGrant(entry)) continue
        await sendEntry(entry)
      }
      now = false
    } while (again)
    scheduleRetry()
  } catch (error) {
    reportError('[submittedQueue] process', error)
  } finally {
    running = null
  }
}

/**
 * Sends what can be sent. One run at a time: a call during a run asks for
 * another pass. `retryNow` skips the retry delay, for a launch, a sign-in,
 * a reconnect or a return to the app.
 */
export function processSubmittedQueue({
  retryNow = false,
}: { retryNow?: boolean } = {}): Promise<void> {
  if (running) {
    again = true
    againNow ||= retryNow
    return running
  }
  running = runPasses(retryNow)
  return running
}
