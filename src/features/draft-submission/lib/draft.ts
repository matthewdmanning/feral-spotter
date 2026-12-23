/**
 * features/draft-submission/lib/draft.ts
 *
 * The one owner of Submission draft teardown (#292).
 *
 * A draft is exactly four persisted stores — `submission-store`,
 * `photo-store`, `bounding-box-store` and `active-cat-flow-store`. Every
 * caller used to re-enumerate that list by hand, differently and
 * incompletely each time, which is how `bounding-box-store` ended up never
 * cleared at all and a stale `activeCatId` survived a Reset to reattach the
 * previous draft's boxes to the next one.
 *
 * `submissionCache` is *history*, not draft: it stays outside the boundary
 * `submissionCache` is *history*, not draft: it stays outside the boundary
 * and is disposed differently per verb — hard-deleted on discard, moved to
 * 'Sending' on complete, where the saved upload queue takes it on (#590,
 * ADR-0013). Teardown never touches what a queued Sighting owns.
 * `stopLocationCapture()` lives behind the seam because the GPS watch is
 * draft-scoped and is precisely the side effect a third caller forgets;
 * without it `location.ts`'s recheck timer reacquires GPS for the rest of the
 * process lifetime.
 *
 * Plain async functions, not a hook and not a store: every caller already
 * runs inside a callback, and zustand `getState()` works outside React.
 *
 * Deliberately no `startDraft()` — `usePhotoStore` mints its submission id
 * atomically inside its own `set`, and an explicit start would reintroduce
 * the non-atomic window `2357000` fixed. It follows the photo-pool work.
 */

import { randomUUID } from 'expo-crypto'
import { create } from 'zustand'
import { stopLocationCapture } from '@/src/core/location/liveFix'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import {
  hydrateSubmittedQueue,
  persistSubmittedQueue,
  useSubmittedQueueStore,
  type QueuedSubmission,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { fireAnalyticsEvent } from '@/src/features/draft-submission/lib/analytics'
import {
  buildCacheMetadata,
  toCachedPhoto,
} from '@/src/features/draft-submission/lib/payload'
import { toCachedCat } from '@/src/features/draft-submission/lib/profilePhoto'
import {
  copyPhotoIntoQueue,
  deleteQueuedFiles,
  sweepQueuedFiles,
} from '@/src/features/draft-submission/lib/queueFiles'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import {
  cancelPhotoUploads,
  handOffPhotoUploads,
  syncPhotoUploads,
} from '@/src/features/draft-submission/lib/upload/draftUploads'
import { deleteSubmissionUploads } from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { confirmedSharing } from '@/src/features/organizations/sharing/lib/consent'
import { EVENTS, reportError } from '@/src/shared/analytics/analytics'
import { SUBMISSION_STALE_MS } from '@/src/shared/config/constants'
import { organizationCopy } from '@/src/shared/config/text'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import {
  clearCurrentCacheId,
  createSubmissionCache,
  deleteSubmissionCache,
  getCurrentCacheId,
  getSubmissionCache,
  transitionSubmission,
  type SubmissionCacheFile,
} from '@/src/shared/lib/submissionCache'
import { missingDraftContent } from '@/src/shared/utils/validation'
import type { SubmissionPhoto } from '@/src/shared/types'

// ─── The draft lock ──────────────────────────────────────────────────────────
//
// One submit at a time, and no discard while it runs: clearing the photo
// pool mid-send would send the cats with no photos. The lock lives here,
// next to the only two operations it guards, so no caller can forget it.

const useDraftBusyStore = create<{ busy: boolean }>(() => ({ busy: false }))

function setBusy(busy: boolean): void {
  useDraftBusyStore.setState({ busy })
}

/** True while a submit is running. */
export function isDraftBusy(): boolean {
  return useDraftBusyStore.getState().busy
}

/** The UI disables draft controls while busy. */
export function useDraftBusy(): boolean {
  return useDraftBusyStore((s) => s.busy)
}

/**
 * Wipes the four draft-owned stores, stops the draft-scoped GPS watch and
 * drops the draft's uploads — unless the saved queue now holds the
 * Submission, whose uploads carry on.
 */
function tearDownDraftState(deferFileDeletion = false): void {
  const { submissionId } = usePhotoStore.getState()
  if (submissionId && !isQueued(submissionId)) cancelPhotoUploads(submissionId)
  useSubmissionStore.getState().clearDraft()
  usePhotoStore.getState().clearPhotos(deferFileDeletion)
  useBoundingBoxStore.getState().clearAll()
  useActiveCatFlowStore.getState().setActiveCatId(null)
  stopLocationCapture()
}

const isQueued = (submissionId: string): boolean =>
  useSubmittedQueueStore.getState().entries.some((e) => e.id === submissionId)

/**
 * Reads the saved queue. False when it cannot be read: then nothing in the
 * cloud may be deleted, since a queued Sighting might own it.
 */
async function queueReadable(): Promise<boolean> {
  try {
    await hydrateSubmittedQueue()
    return true
  } catch (error) {
    reportError('[draft] read upload queue', error)
    return false
  }
}

/** True when a draft exists: a current history row or a minted submission id. */
export async function hasDraft(): Promise<boolean> {
  if (usePhotoStore.getState().submissionId !== null) return true
  return (await getCurrentCacheId()) !== null
}

/**
 * Reset semantics: the draft is thrown away, so its history row goes with it.
 * `deleteSubmissionCache` already clears the current pointer when it matches.
 *
 * Also fires the #293 best-effort delete of anything already uploaded for
 * this draft. Photos upload fire-and-forget at capture, so a draft being
 * discarded has usually already put objects in the bucket — and without
 * `metadata.json` they are useless to the project ("no metadata ⇒ no
 * photo"). Read the submission id *before* teardown clears the photo store,
 * and deliberately not awaited: Reset must not block or fail on network
 * I/O. The `sweepPhotosWithoutMetadata` scheduled function is the backstop
 * for every case this misses.
 *
 * Refused while a submit runs; returns whether the draft was discarded.
 */
export async function discardDraft(): Promise<boolean> {
  if (isDraftBusy()) return false
  const cacheId = await getCurrentCacheId()
  if (cacheId) await deleteSubmissionCache(cacheId)

  const readable = await queueReadable()
  const submissionId = usePhotoStore.getState().submissionId
  const uid = authProvider.getCurrentUser()?.uid
  if (readable && submissionId && uid && !isQueued(submissionId))
    void deleteSubmissionUploads(uid, submissionId)

  tearDownDraftState()
  return true
}

const draftStores = [
  useSubmissionStore,
  usePhotoStore,
  useBoundingBoxStore,
  useActiveCatFlowStore,
]

/** Resolves once a persisted store has read its saved state. */
async function whenHydrated(
  store: (typeof draftStores)[number],
): Promise<void> {
  if (store.persist.hasHydrated()) return
  await store.persist.rehydrate()
  if (!store.persist.hasHydrated()) {
    throw new Error('Could not restore draft state')
  }
}

/**
 * Start-up survival rule (#424): a draft outlives the app process only while
 * it holds a photo or a cat (#503) and was last changed within
 * SUBMISSION_STALE_MS. Anything else is discarded in full — an empty draft
 * has nothing worth keeping, and a stale one would otherwise lock the other
 * photo entrypoint for good.
 *
 * Waits for every draft store to hydrate first: a store that hydrates after
 * the teardown would write its saved state back over the cleared one.
 * A pool without a valid last-change time cannot be dated safely and is discarded.
 */
export async function discardUnsurvivingDraft(
  now: number,
  onCaptureReady?: () => void,
): Promise<void> {
  await Promise.all(draftStores.map(whenHydrated))
  const readable = await queueReadable()
  const { entries } = useSubmittedQueueStore.getState()
  if (readable) sweepQueuedFiles(entries.map((e) => e.id))
  const { photos, updated_at, submissionId } = usePhotoStore.getState()
  const oldCacheId = await getCurrentCacheId()
  // The process died after the queue saved this draft and before the draft
  // was cleared. The queue owns it now.
  const queued = entries.find((e) => e.id === submissionId)
  if (queued) {
    tearDownDraftState(true)
    if (oldCacheId === queued.cacheId) await clearCurrentCacheId()
    onCaptureReady?.()
    return
  }
  const row = oldCacheId ? await getSubmissionCache(oldCacheId) : null
  // The process died mid-send, so whether it landed is unknown. 'Failed'
  // makes it resumable and tells the user to send it again; a resend
  // overwrites the same objects.
  if (row?.status === 'Sending') await transitionSubmission(row.id, 'Failed')
  // Once a send started, metadata.json may be in the bucket. Its photos and
  // row are the user's sent Sighting, not abandoned draft data.
  const sendStarted = row != null && row.status !== 'In Progress'

  // A cat-only draft (Just Describe, #503) has an undated pool; its row
  // dates it instead. A photo draft takes the later of its pool and row
  // dates: the row also moves on cat and box edits (LOGIC-3). An undated
  // pool still cannot be dated safely.
  const hasCats = useSubmissionStore.getState().cats.length > 0
  const rowChange = row ? Date.parse(row.updated_at) : NaN
  const lastChange =
    photos.length > 0
      ? updated_at != null && Number.isFinite(rowChange)
        ? Math.max(updated_at, rowChange)
        : updated_at
      : hasCats && row
        ? rowChange
        : null
  const survives =
    Number.isFinite(lastChange ?? NaN) &&
    now - (lastChange as number) <= SUBMISSION_STALE_MS
  if (!survives) {
    const oldSubmissionId = usePhotoStore.getState().submissionId
    const uid = authProvider.getCurrentUser()?.uid

    tearDownDraftState(true)
    if (oldCacheId) await clearCurrentCacheId()
    onCaptureReady?.()

    if (sendStarted) return
    if (oldCacheId) await deleteSubmissionCache(oldCacheId)
    if (readable && oldSubmissionId && uid)
      void deleteSubmissionUploads(uid, oldSubmissionId)
    return
  }

  onCaptureReady?.()
}

/**
 * Submit semantics: the history row survives as 'Sending' and only the
 * current pointer is released. Returns the post-move snapshot, taken before
 * the pointer is cleared, for SUBMISSION_SENDING. Only submitDraft calls it,
 * once the queue has saved the Submission; exported for the teardown
 * invariant test.
 */
export async function completeDraft(
  patch: Parameters<typeof transitionSubmission>[2] = {},
): Promise<SubmissionCacheFile | null> {
  let snapshot: SubmissionCacheFile | null = null
  try {
    const cacheId = await getCurrentCacheId()
    if (cacheId) {
      snapshot = await transitionSubmission(cacheId, 'Sending', patch)
      await clearCurrentCacheId()
    }
  } catch (error) {
    // The queue already holds the Submission; the draft must still clear.
    reportError('[draft] release history row', error)
  }
  tearDownDraftState()
  return snapshot
}

// ─── Submit ──────────────────────────────────────────────────────────────────

export type SubmitOutcome =
  | { kind: 'queued' }
  | { kind: 'busy' }
  | { kind: 'incomplete'; messages: string[] }
  | { kind: 'sharing-unconfirmed'; message: string }
  | { kind: 'superseded' }
  | { kind: 'failed' }

/** #265 hard blocks, read from the stores as they are now. */
function missingContent(): string[] {
  return missingDraftContent(
    useSubmissionStore.getState().cats.length,
    usePhotoStore.getState().photos.length,
  )
}

/** The Organization choices to send with the queued Sighting. */
function queuedChoices(
  uid: string,
  sharing: ReturnType<typeof confirmedSharing>,
): Pick<QueuedSubmission, 'sharing' | 'declines'> {
  const draft = useSubmissionStore.getState().organizationSharing
  const declined =
    useOrganizationsFlag.getState().enabled && draft?.ownerUid === uid
      ? (draft.declinedIds ?? []).filter(
          (id) => !draft.selectedIds.includes(id),
        )
      : []
  return {
    sharing: sharing && {
      selectedIds: sharing.draft.selectedIds,
      organizationNames: sharing.draft.organizationNames,
      anonymous: sharing.draft.anonymous,
      catalogVersion: sharing.draft.catalogVersion,
      settings: sharing.settings,
      epochs: sharing.epochs,
      email: useAuthStore.getState().user?.email ?? null,
    },
    declines:
      draft && declined.length
        ? { organizationIds: declined, catalogVersion: draft.catalogVersion }
        : null,
  }
}

/** The history row every queued Sighting shows its status on. */
async function currentRowId(): Promise<string> {
  const current = await getCurrentCacheId()
  if (current) return current
  const { submission } = useSubmissionStore.getState()
  const row = await createSubmissionCache(
    randomUUID(),
    buildCacheMetadata(submission),
  )
  return row.id
}

/**
 * Saves the queue entry, taking over its uploads, and waits for the write.
 * Undone on failure, so the draft stays the only owner.
 */
async function saveEntry(entry: QueuedSubmission): Promise<void> {
  useSubmittedQueueStore.getState().add(entry)
  // At once, before the queue's worker can find the draft's waiting uploads.
  handOffPhotoUploads(entry.id)
  try {
    await persistSubmittedQueue()
  } catch (error) {
    useSubmittedQueueStore.getState().remove(entry.id)
    syncPhotoUploads()
    throw error
  }
}

/**
 * Builds the queue entry from the draft, with its own copies of the photo
 * files. Null when the draft's photos changed during the copy.
 */
async function queueDraft(
  submissionId: string,
  uid: string,
  sharing: ReturnType<typeof confirmedSharing>,
): Promise<QueuedSubmission | null> {
  const { photos } = usePhotoStore.getState()
  const cacheId = await currentRowId()
  const owned = new Map<string, Pick<SubmissionPhoto, 'uri' | 'raw_uri'>>()
  for (const photo of photos) {
    owned.set(photo.local_id, await copyPhotoIntoQueue(submissionId, photo))
  }
  // Read again: uploads that landed during the copy are kept.
  const now = usePhotoStore.getState()
  if (
    now.submissionId !== submissionId ||
    now.photos.length !== photos.length ||
    now.photos.some((p) => !owned.has(p.local_id))
  ) {
    return null
  }
  const { cats, submission } = useSubmissionStore.getState()
  const entry: QueuedSubmission = {
    id: submissionId,
    uid,
    cacheId,
    submission,
    cats,
    // Confirmation order — the Profile Pic fallback is the first box.
    boxes: Object.fromEntries(
      cats.map((cat) => [
        cat.local_id,
        useBoundingBoxStore.getState().getBoxesForCat(cat.local_id),
      ]),
    ),
    photos: now.photos.map((photo) => ({
      ...photo,
      ...owned.get(photo.local_id),
    })),
    ...queuedChoices(uid, sharing),
    status: 'waiting',
    attempts: 0,
  }
  await saveEntry(entry)
  return entry
}

/**
 * Hands the current draft to the saved upload queue (#590), under the draft
 * lock: validate, give the queue its own copies of the photo files, save the
 * entry, then move the row to 'Sending' and tear the draft down. Nothing
 * waits on an upload. A failure keeps every draft store for the retry.
 *
 * Navigation stays with the caller: its ordering against the create
 * screen's auto-skip effect is load-bearing (#189).
 */
export async function submitDraft(): Promise<SubmitOutcome> {
  if (isDraftBusy()) return { kind: 'busy' }
  const missing = missingContent()
  if (missing.length > 0) return { kind: 'incomplete', messages: missing }

  // Organization sharing must be confirmed as it stands now; a changed
  // choice needs the user, so it is reported before the lock is taken.
  let sharing: ReturnType<typeof confirmedSharing> = null
  const uid = useAuthStore.getState().user?.uid
  try {
    if (uid) sharing = confirmedSharing(uid)
  } catch (error) {
    return {
      kind: 'sharing-unconfirmed',
      message:
        error instanceof Error
          ? error.message
          : organizationCopy.confirmationError,
    }
  }

  const { submissionId } = usePhotoStore.getState()
  setBusy(true)
  try {
    if (!uid || !submissionId) {
      throw new Error('Missing uid/submissionId for submission')
    }
    await hydrateSubmittedQueue()
    let entry: QueuedSubmission | null = null
    try {
      entry = await queueDraft(submissionId, uid, sharing)
    } finally {
      if (!entry) deleteQueuedFiles(submissionId)
    }
    if (!entry) return { kind: 'superseded' }

    // The history row outlives the draft and its files.
    const { boxes, cats, photos, submission } = entry
    const row = await completeDraft({
      cats: cats.map((cat) => toCachedCat(cat, boxes[cat.local_id] ?? [])),
      photos: photos.map(toCachedPhoto),
      user_id: uid,
      submitted_at: new Date().toISOString(),
      metadata: buildCacheMetadata(submission),
    })
    if (row) fireAnalyticsEvent(EVENTS.SUBMISSION_SENDING, row)
    void processSubmittedQueue()
    return { kind: 'queued' }
  } catch (error) {
    reportError('[draft] submit', error)
    return { kind: 'failed' }
  } finally {
    setBusy(false)
  }
}
