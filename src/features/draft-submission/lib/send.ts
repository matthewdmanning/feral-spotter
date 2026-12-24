/**
 * lib/send.ts
 * Sends a queued Sighting once all its photos are up: patches each photo's
 * customMetadata, uploads metadata.json, then records the Organization
 * sharing confirmed at Finished. Everything comes from the queue entry, never
 * from the draft stores. Private to submittedQueue.ts.
 */

import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  buildSubmissionPayload,
  foldBoxesIntoCat,
} from '@/src/features/draft-submission/lib/payload'
import { resolveProfileBox } from '@/src/features/draft-submission/lib/profilePhoto'
import {
  finalizeSubmissionPhotoMetadata,
  uploadSubmissionMetadata,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import {
  EMPTY_ORGANIZATION_ACCOUNT,
  persistOrganizationSharing,
  useOrganizationSharingStore,
} from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import {
  SHARING_DISCLOSURE_VERSION,
  buildGrant,
} from '@/src/features/organizations/lib/permissions'
import { FALLBACK_ORGANIZATION_NAME } from '@/src/features/organizations/sharing/lib/sharing'
import { captureHandledError } from '@/src/shared/analytics/analytics'
import type {
  QueuedSharing,
  QueuedSubmission,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import type { SubmissionPhoto } from '@/src/shared/types'

type UploadedPhoto = SubmissionPhoto & {
  cloud_storage_path: string
  cloud_storage_url: string
}

/** Photos the bucket no longer holds, so they must upload again. */
export class MissingPhotoObjectsError extends Error {
  constructor(readonly localIds: string[]) {
    super(`[send] uploaded photos are gone: ${localIds.join(', ')}`)
  }
}

/** A photo, and its DNG if it has one, are both in the bucket. */
export function isFullyUploaded(
  photo: SubmissionPhoto,
): photo is UploadedPhoto {
  return (
    photo.uploaded &&
    photo.cloud_storage_path != null &&
    photo.cloud_storage_url != null &&
    (photo.raw_uri == null || photo.raw_cloud_storage_path != null)
  )
}

/**
 * #264 amendment to ADR-0002: each photo's Storage object is self-describing.
 * A failed patch does not fail the send, except when the object is gone: the
 * server sweeps photos that never got metadata, and metadata.json must not
 * list a photo that is not there.
 */
async function finalizePhotos(
  entry: QueuedSubmission,
  photos: UploadedPhoto[],
): Promise<void> {
  const { latitude, longitude } = entry.submission
  const targets = photos.flatMap((photo) =>
    [photo.cloud_storage_path, photo.raw_cloud_storage_path]
      .filter((path): path is string => path != null)
      .map((path) => ({ path, photo })),
  )
  const results = await Promise.allSettled(
    targets.map(({ path, photo }) =>
      finalizeSubmissionPhotoMetadata(
        path,
        entry.uid,
        latitude,
        longitude,
        photo.camera_config,
      ),
    ),
  )
  const gone = new Set<string>()
  results.forEach((result, i) => {
    if (result.status !== 'rejected') return
    const localId = targets[i].photo.local_id
    const { code } = (result.reason ?? {}) as { code?: string }
    if (code === 'storage/object-not-found') {
      gone.add(localId)
      return
    }
    console.error(
      '[send] finalizeSubmissionPhotoMetadata failed:',
      localId,
      result.reason,
    )
    captureHandledError('[send] finalizeSubmissionPhotoMetadata')
  })
  if (gone.size > 0) throw new MissingPhotoObjectsError([...gone])
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameValue(item, b[i]))
    )
  }
  const keysA = Object.keys(a as Record<string, unknown>)
  const keysB = Object.keys(b as Record<string, unknown>)
  if (keysA.length !== keysB.length) return false
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      sameValue(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      ),
  )
}

/**
 * Grants for the Organizations chosen at Finished. One revoked since then
 * gets nothing; changed sharing settings hold the grant for the user to
 * confirm again.
 */
function enqueueGrants(
  submissionId: string,
  uid: string,
  sharing: QueuedSharing,
): void {
  const state = useOrganizationSharingStore.getState()
  const account = state.accounts[uid] ?? EMPTY_ORGANIZATION_ACCOUNT
  const email = useAuthStore.getState().user?.email ?? null
  const changed =
    email !== sharing.email || !sameValue(account.settings, sharing.settings)
  const granted = sharing.selectedIds.filter(
    (id) =>
      (account.ledger.epochs[id] ?? 0) === (sharing.epochs[id] ?? 0) &&
      !account.outbox.some(
        (item) =>
          item.action === 'revokeOrganization' && item.organizationId === id,
      ),
  )
  if (granted.length === 0) return
  state.remember(uid, granted)
  for (const organizationId of granted) {
    useOrganizationSharingStore.getState().enqueue(uid, {
      action: 'grant',
      organizationId,
      organizationName:
        sharing.organizationNames?.[organizationId] ??
        FALLBACK_ORGANIZATION_NAME,
      grant: buildGrant({
        submissionId,
        organizationId,
        catalogVersion: sharing.catalogVersion,
        epoch: sharing.epochs[organizationId] ?? 0,
        anonymous: sharing.anonymous,
        settings: sharing.settings,
        email: sharing.email,
      }),
      ...(changed && { requiresConfirmation: true }),
    })
  }
}

/** Queues the grants and declines in the sharing outbox. */
async function enqueueSharing(entry: QueuedSubmission): Promise<void> {
  const { sharing, declines, uid } = entry
  if (!sharing && !declines) return
  const { persist } = useOrganizationSharingStore
  if (!persist.hasHydrated()) await persist.rehydrate()
  if (sharing) enqueueGrants(entry.id, uid, sharing)
  const { organizationIds = [], catalogVersion = '' } = declines ?? {}
  for (const organizationId of organizationIds) {
    useOrganizationSharingStore.getState().enqueue(uid, {
      action: 'decline',
      organizationId,
      submissionId: entry.id,
      catalogVersion,
      disclosureVersion: SHARING_DISCLOSURE_VERSION,
    })
  }
  await persistOrganizationSharing()
  if (useAuthStore.getState().user?.uid === uid) {
    void useOrganizationSharingStore.getState().sync(uid)
  }
}

/**
 * Sends a queued Sighting's metadata. Throws, sending nothing, unless every
 * photo is uploaded and still in the bucket.
 */
export async function sendQueuedSubmission(
  entry: QueuedSubmission,
): Promise<void> {
  const photos = entry.photos.filter(isFullyUploaded)
  if (photos.length !== entry.photos.length) {
    throw new Error('[send] photos are still uploading')
  }
  // #264: box geometry is folded into each cat, with its photo's path.
  const cloudPathByLocalId = new Map(
    photos.map((p) => [p.local_id, p.cloud_storage_path]),
  )
  const catsWithBoxes = entry.cats.map((cat) => {
    const boxes = entry.boxes[cat.local_id] ?? []
    return foldBoxesIntoCat(
      {
        ...cat,
        profile_photo_local_id: resolveProfileBox(
          boxes,
          cat.profile_photo_local_id,
        )?.photo_local_id,
      },
      boxes,
      cloudPathByLocalId,
    )
  })
  const payload = buildSubmissionPayload({
    submission: entry.submission,
    catsWithBoxes,
    uploadedPhotos: photos,
  })

  await finalizePhotos(entry, photos)
  await uploadSubmissionMetadata(payload, entry.uid, entry.id)
  await enqueueSharing(entry)
}
