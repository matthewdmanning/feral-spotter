/**
 * features/draft-submission/hooks/useDraftSync.ts
 * Background work Sighting Details runs for the open draft: make sure it
 * has a cache row, keep the row's cats and photos current for its Reports
 * card, re-queue photos left un-uploaded, and commit the Live location fix
 * when it resolves.
 */

import { reportError } from '@/src/shared/analytics/analytics'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import {
  useSubmissionStore,
  type ObservedCat,
} from '@/src/shared/hooks/useSubmissionStore'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import {
  createSubmissionCache,
  getCurrentCacheId,
  UNSENT_STATUSES,
  updateSubmissionCache,
} from '@/src/shared/lib/submissionCache'
import {
  startLocationCapture,
  useLocationCapture,
} from '@/src/core/location/liveFix'
import { LOCATION_STALE_THRESHOLD_MS } from '@/src/core/location/location'
import { syncPhotoUploads } from '@/src/features/draft-submission/lib/upload/draftUploads'
import {
  buildCacheMetadata,
  toCachedPhoto,
} from '@/src/features/draft-submission/lib/payload'
import { toCachedCat } from '@/src/features/draft-submission/lib/profilePhoto'
import type { SubmissionPhoto } from '@/src/shared/types'
import { randomUUID } from 'expo-crypto'
import { useEffect } from 'react'

/**
 * Copy the draft's cats and photos onto its unsent row ('In Progress', or
 * 'Failed' after a send that did not land). A row being sent or already sent
 * is left alone: Submit wrote its final copy, and clearDraft() empties the
 * stores. The status check runs inside the cache's write chain, so it cannot
 * race Submit's own status writes.
 */
async function syncDraftToRow(
  cats: ObservedCat[],
  photos: SubmissionPhoto[],
): Promise<void> {
  const id = await getCurrentCacheId()
  if (!id) return
  const { getBoxesForCat } = useBoundingBoxStore.getState()
  await updateSubmissionCache(
    id,
    {
      cats: cats.map((cat) => toCachedCat(cat, getBoxesForCat(cat.local_id))),
      photos: photos.map(toCachedPhoto),
    },
    UNSENT_STATUSES,
  )
}

/**
 * What the row copies of the photo pool. Upload progress is left out: it
 * changes every 250ms per uploading photo and the row does not store it.
 */
function photoRowSignature(photos: SubmissionPhoto[]): string {
  return JSON.stringify(photos.map(toCachedPhoto))
}

/**
 * A camera draft left with no location, shot recently enough that the user
 * is likely still where the photos were taken. An older draft gets no new
 * reading: it could record somewhere else, and be trusted as a Live fix.
 */
function needsFixAfterRestart(): boolean {
  const { submission } = useSubmissionStore.getState()
  if (submission.location_source !== 'device' || submission.latitude != null)
    return false
  const oldest = Date.now() - LOCATION_STALE_THRESHOLD_MS
  return usePhotoStore
    .getState()
    .photos.some((p) => Date.parse(p.captured_at ?? '') >= oldest)
}

export function useDraftSync(): void {
  const submission = useSubmissionStore((s) => s.submission)
  const cats = useSubmissionStore((s) => s.cats)
  const photoSignature = usePhotoStore((s) => photoRowSignature(s.photos))
  const { user } = useAuth()
  const uid = user?.uid
  const setSubmissionLocation = useSubmissionStore(
    (s) => s.setSubmissionLocation,
  )
  const capture = useLocationCapture()

  // Mount-once (#224 follow-up): this only needs to ensure a cache row
  // exists for the current draft, not react to every field edit. Depending
  // on submission.* fields here made it re-run when handleDone's
  // clearDraft() reset them to defaults mid-navigation (post-Submit,
  // before this screen unmounts) — current was just cleared by
  // clearCurrentCacheId(), so getCurrentCacheId() came back null and this
  // created a stray empty cache row for the already-submitted draft.
  useEffect(() => {
    ;(async () => {
      if (!(await getCurrentCacheId())) {
        await createSubmissionCache(
          randomUUID(),
          buildCacheMetadata(submission),
        )
        // The sync below ran before this row existed; the photos are
        // already in the draft, so copy them now.
        await syncDraftToRow(
          useSubmissionStore.getState().cats,
          usePhotoStore.getState().photos,
        )
      }
    })().catch((error) => {
      reportError('[useDraftSync] create row', error)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The In Progress card reads its cat count and photo time from the row,
  // so the row must not wait for Submit.
  useEffect(() => {
    void syncDraftToRow(cats, usePhotoStore.getState().photos).catch(
      (error) => {
        reportError('[useDraftSync] syncDraftToRow', error)
      },
    )
  }, [cats, photoSignature])

  // A photo whose upload failed, or a draft restored after the app was
  // killed mid-upload, has nothing uploading it. Re-queue on open so Submit
  // is not left waiting on an upload that never runs.
  // Keyed on uid: a sign-in that lands after mount still starts them.
  useEffect(() => {
    if (uid) syncPhotoUploads()
  }, [uid])

  // The camera starts the Live fix, so a restart leaves nothing watching.
  useEffect(() => {
    if (capture.status === 'idle' && needsFixAfterRestart())
      void startLocationCapture()
    // Once per visit: a later 'idle' means the draft was torn down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Commit the Live fix once it resolves. Mid-watch, commit only a reading
  // better than the draft's, so an early Submit still sends coordinates and
  // a reacquire's worse candidates can't clobber a good fix. Never overwrite
  // a map picker location (location_source === 'pin').
  useEffect(() => {
    const fix = capture.result
    if (submission.location_source === 'pin' || !fix) return
    const better =
      submission.latitude == null ||
      (fix.accuracy ?? Infinity) < (submission.accuracy ?? Infinity)
    if (capture.status === 'resolved' || better) setSubmissionLocation(fix)
  }, [
    capture.status,
    capture.result,
    submission.location_source,
    submission.latitude,
    submission.accuracy,
    setSubmissionLocation,
  ])
}
