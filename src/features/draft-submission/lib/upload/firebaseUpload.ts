/**
 * Uploads a submission photo directly to Cloud Storage via
 * @react-native-firebase/storage's putFile (resumable, survives spotty field
 * network — see docs/adr/0005-firebase-storage-for-uploads.md).
 *
 * Object path: submissions/{uid}/{submissionId}/{fileName} — uid is the
 * signed-in Firebase Auth uid directly. storage.rules/firestore.rules check
 * ownership by comparing this segment against request.auth.uid, so there's
 * no cross-language hash computation that the two sides need to agree on
 * (previously a salted SHA-256, dropped 2026-08-16 — product decision: a
 * Firebase Auth uid is already opaque/third-party-issued, hashing it added
 * no privacy benefit, and the raw uid helps locate a user's objects later.
 * See storage.rules for the full reasoning, including why the hash's
 * cross-language byte-for-byte match was never actually confirmed).
 */
import { captureHandledError } from '@/src/shared/analytics/analytics'
import { getApp } from '@react-native-firebase/app'
import {
  connectStorageEmulator,
  deleteObject,
  getDownloadURL,
  getMetadata,
  getStorage,
  listAll,
  putFile,
  ref,
  updateMetadata,
  uploadString,
  type FirebaseStorage,
  type StorageReference,
} from '@react-native-firebase/storage'
import {
  FIREBASE_EMULATOR_HOST,
  IS_DEV_FLAVOR,
  STORAGE_EMULATOR_PORT,
  UPLOADS_MOCK,
  USE_FIREBASE_EMULATOR,
} from '@/src/shared/config/constants'
import type {
  PhotoCameraConfig,
  PhotoUploadResponse,
  SubmissionApiPayload,
  SubmissionPhoto,
} from '@/src/shared/types'
import {
  metadataObjectPath,
  photoObjectPath,
  rawPhotoObjectPath,
  submissionFolder,
} from '@/src/features/draft-submission/lib/upload/submissionLayout'
import { photoContentType } from '@/src/shared/utils/photoFormat'
import { RELEASE_BUCKET_NAME } from '@/src/shared/config/submissionLimits'
import {
  admitMetadataUpload,
  admitPhotoUpload,
} from '@/src/features/draft-submission/lib/upload/uploadAdmission'

const RELEASE_BUCKET_URL = `gs://${RELEASE_BUCKET_NAME}`

/**
 * Release builds name the release bucket. A dev flavor build signs in to the
 * dev Firebase project, so it uses that project's default bucket from its
 * git-ignored Firebase config file.
 */
const openSubmissionStorage = (): FirebaseStorage =>
  IS_DEV_FLAVOR
    ? getStorage(getApp())
    : getStorage(getApp(), RELEASE_BUCKET_URL)

let storageInstance: FirebaseStorage | null = null

const DNG_CONTENT_TYPE = 'image/x-adobe-dng'

/** Use this function to upload one local file while mapping task progress. */
async function uploadFile(
  reference: StorageReference,
  localUri: string,
  metadata: { contentType: string; customMetadata?: Record<string, string> },
  onProgress: ((percent: number) => void) | undefined,
  progressStart: number,
  progressSpan: number,
): Promise<void> {
  const task = putFile(reference, localUri, metadata)
  if (onProgress) {
    task.on('state_changed', (snapshot) => {
      if (snapshot.totalBytes <= 0) return
      onProgress(
        progressStart +
          (snapshot.bytesTransferred / snapshot.totalBytes) * progressSpan,
      )
    })
  }
  await task
}

// One lazily-created, memoized Storage instance so the emulator connection
// (which errors if called more than once per instance) only ever happens
// once, regardless of how many of this file's functions run.
function getSubmissionRef(path: string): StorageReference {
  if (!storageInstance) {
    // Memoized only once the emulator is connected: if connecting throws,
    // the next call retries instead of silently using the live bucket.
    const instance = openSubmissionStorage()
    if (USE_FIREBASE_EMULATOR) {
      connectStorageEmulator(
        instance,
        FIREBASE_EMULATOR_HOST,
        STORAGE_EMULATOR_PORT,
      )
      // connectStorageEmulator never fails on its own — it just points the
      // SDK at this URL. If nothing's actually listening there, an upload
      // would only fail later with a generic network error. Ping it now so
      // a forgotten `firebase emulators:start` is loud and immediate
      // instead.
      const emulatorUrl = `http://${FIREBASE_EMULATOR_HOST}:${STORAGE_EMULATOR_PORT}`
      fetch(emulatorUrl).catch(() => {
        console.error(
          `[firebaseUpload] EXPO_PUBLIC_USE_FIREBASE_EMULATOR is set but the Storage emulator at ${FIREBASE_EMULATOR_HOST}:${STORAGE_EMULATOR_PORT} is unreachable. Run \`firebase emulators:start\` before test-driving in emulator mode.`,
        )
      })
    }
    storageInstance = instance
  }
  return ref(storageInstance, path)
}

export async function uploadSubmissionPhoto(
  photo: SubmissionPhoto,
  uid: string,
  submissionId: string,
  onProgress?: (percent: number) => void,
): Promise<PhotoUploadResponse> {
  // storage.rules accepts only photo-0 … photo-9: the slot is the name.
  if (photo.upload_slot == null) {
    throw new Error(`[uploadSubmissionPhoto] ${photo.local_id} has no slot`)
  }
  const uploadJpeg = !photo.uploaded || photo.cloud_storage_path == null
  // New bytes always go to the slot's one photo-N.jpg (#487). A persisted
  // path is kept only for a JPEG that is already up.
  const jpegPath =
    uploadJpeg || photo.cloud_storage_path == null
      ? photoObjectPath(uid, submissionId, photo.upload_slot)
      : photo.cloud_storage_path
  const jpegReference = getSubmissionRef(jpegPath)
  const rawPath = photo.raw_uri
    ? (photo.raw_cloud_storage_path ??
      rawPhotoObjectPath(uid, submissionId, photo.upload_slot))
    : undefined
  const rawUri = photo.raw_uri
  const rawReference = rawPath ? getSubmissionRef(rawPath) : undefined
  const uploadRaw = rawPath != null && photo.raw_cloud_storage_path == null
  const slot = photo.upload_slot

  const transfer = () =>
    transferPhotoBytes({
      photo,
      jpegPath,
      jpegReference,
      rawPath,
      rawReference,
      rawUri,
      uploadJpeg,
      uploadRaw,
      onProgress,
    })
  if (uploadJpeg || uploadRaw) {
    // #486: bytes need an upload grant. A token that lost its grant to an
    // out-of-order claim write is refused once; ask again and retry.
    await admitPhotoUpload(submissionId, slot, uploadRaw)
    try {
      await transfer()
    } catch (error) {
      if ((error as { code?: string }).code !== 'storage/unauthorized')
        throw error
      await admitPhotoUpload(submissionId, slot, uploadRaw, { force: true })
      await transfer()
    }
  } else {
    await transfer()
  }

  const cloud_storage_url =
    !uploadJpeg && photo.cloud_storage_url
      ? photo.cloud_storage_url
      : await getDownloadURL(jpegReference)
  const raw_cloud_storage_url = rawReference
    ? (photo.raw_cloud_storage_url ?? (await getDownloadURL(rawReference)))
    : undefined
  return {
    cloud_storage_path: jpegPath,
    cloud_storage_url,
    ...(rawPath && {
      raw_cloud_storage_path: rawPath,
      raw_cloud_storage_url,
    }),
  }
}

/** Use this function to write a slot's pending JPEG, DNG and pair link. */
async function transferPhotoBytes({
  photo,
  jpegPath,
  jpegReference,
  rawPath,
  rawReference,
  rawUri,
  uploadJpeg,
  uploadRaw,
  onProgress,
}: {
  photo: SubmissionPhoto
  jpegPath: string
  jpegReference: StorageReference
  rawPath: string | undefined
  rawReference: StorageReference | undefined
  rawUri: string | undefined
  uploadJpeg: boolean
  uploadRaw: boolean
  onProgress: ((percent: number) => void) | undefined
}): Promise<void> {
  if (uploadJpeg) {
    // The name is always .jpg, so the type must be explicit (#487).
    await uploadFile(
      jpegReference,
      photo.uri,
      {
        contentType: photoContentType(photo.uri),
        ...(rawPath && { customMetadata: { paired_dng_path: rawPath } }),
      },
      onProgress,
      0,
      rawPath ? 50 : 100,
    )
  } else if (rawPath && uploadRaw) {
    const existing = await getMetadata(jpegReference)
    await updateMetadata(jpegReference, {
      customMetadata: {
        ...(existing.customMetadata ?? {}),
        paired_dng_path: rawPath,
      },
    })
  }

  if (rawReference && rawPath && uploadRaw) {
    if (!rawUri)
      throw new Error(
        `[uploadSubmissionPhoto] ${photo.local_id} has no DNG uri`,
      )
    await uploadFile(
      rawReference,
      rawUri,
      {
        contentType: DNG_CONTENT_TYPE,
        customMetadata: { paired_jpeg_path: jpegPath },
      },
      onProgress,
      uploadJpeg ? 50 : 0,
      uploadJpeg ? 50 : 100,
    )
  }
}

/**
 * Uploads the final submission's cats/metadata/photo-paths as
 * submissions/{uid}/{submissionId}/metadata.json — same bucket and object
 * path convention as the photos, so a submission is one self-contained
 * folder in Cloud Storage rather than split across Storage and a separate
 * backend. See storage.rules for the matching write rule.
 *
 * UPLOADS_MOCK short-circuits this for test drives with no real Firebase
 * project access — must be set explicitly (EXPO_PUBLIC_UPLOADS_MOCK=true),
 * never inferred from __DEV__.
 */
export async function uploadSubmissionMetadata(
  payload: SubmissionApiPayload,
  uid: string,
  submissionId: string,
): Promise<void> {
  if (UPLOADS_MOCK) return

  const objectPath = metadataObjectPath(uid, submissionId)
  const reference = getSubmissionRef(objectPath)
  const write = () =>
    uploadString(reference, JSON.stringify(payload), 'raw', {
      contentType: 'application/json',
      customMetadata: { user_id: uid },
    })

  // #486: metadata.json counts against the quota, so it needs a grant too.
  await admitMetadataUpload(submissionId)
  try {
    await write()
  } catch (error) {
    if ((error as { code?: string }).code !== 'storage/unauthorized')
      throw error
    await admitMetadataUpload(submissionId, { force: true })
    await write()
  }
}

/**
 * Backfills a photo's Storage object with the submission's finalized
 * location, its own upload time, and the owning user id — set at Submit,
 * once those values are settled, not at initial upload. Images are
 * consumed separately from metadata.json downstream (ML pipeline export),
 * so each object must be self-describing on its own (#264 amendment to
 * ADR-0002). Photo time is not written here: metadata.json's `photo_times`
 * is its one durable record (ADR-0003, 2026-11-24).
 *
 * upload_time is read back from the object's own `timeCreated` (the actual
 * moment the bytes landed, set by Storage itself) rather than "now" — this
 * runs at Submit, which can be well after the photo actually uploaded.
 *
 * A camera capture's settings (PhotoCameraConfig) go on as `camera_<key>`
 * entries, so the exported photo says how it was taken. Library picks have
 * none.
 */
export async function finalizeSubmissionPhotoMetadata(
  objectPath: string,
  userId: string,
  latitude?: number,
  longitude?: number,
  cameraConfig?: PhotoCameraConfig,
): Promise<void> {
  if (UPLOADS_MOCK) return

  const photoPath =
    /^submissions\/([^/]+)\/([^/]+)\/photo-([0-9])[.](jpg|jpeg|png|heic|heif|dng)$/.exec(
      objectPath,
    )
  if (!photoPath || photoPath[1] !== userId)
    throw new Error('Invalid submission photo path')
  const [, , submissionId, slot, extension] = photoPath
  const reference = getSubmissionRef(objectPath)

  const existing = await getMetadata(reference)

  const cameraEntries = Object.fromEntries(
    Object.entries(cameraConfig ?? {}).map(([key, value]) => [
      `camera_${key}`,
      value,
    ]),
  )

  const patch = () =>
    updateMetadata(reference, {
      customMetadata: {
        ...existing.customMetadata,
        ...cameraEntries,
        upload_time: existing.timeCreated,
        user_id: userId,
        ...(latitude != null &&
          longitude != null && {
            location_lat: String(latitude),
            location_lng: String(longitude),
          }),
      },
    })
  await admitPhotoUpload(submissionId, Number(slot), extension === 'dng')
  try {
    await patch()
  } catch (error) {
    if ((error as { code?: string }).code !== 'storage/unauthorized')
      throw error
    await admitPhotoUpload(submissionId, Number(slot), extension === 'dng', {
      force: true,
    })
    await patch()
  }
}

/**
 * #293, client half of "no metadata ⇒ no photo": best-effort delete of a
 * discarded draft's uploaded objects.
 *
 * Deliberately best-effort and non-throwing. This runs from
 * `discardDraft()`, and Reset must never fail or block on network I/O — a
 * user resetting on a train is the common case, not the edge one. Anything
 * this misses (offline, force-quit, or a user who simply walks away without
 * resetting at all) is caught by the `sweepPhotosWithoutMetadata` scheduled
 * function after its retention window.
 *
 * Only ever called for a draft being thrown away, never for a submitted
 * one — `completeDraft()` does not call it, because a submitted
 * submission's objects are exactly what we are keeping.
 */
export async function deleteSubmissionUploads(
  uid: string,
  submissionId: string,
): Promise<void> {
  try {
    const prefix = getSubmissionRef(submissionFolder(uid, submissionId))
    const listing = await listAll(prefix)
    await Promise.all(
      listing.items.map((item) =>
        deleteObject(item).catch((error) => {
          console.warn(
            `[firebaseUpload] best-effort delete failed for ${item.fullPath}`,
            error,
          )
          captureHandledError('[firebaseUpload] delete submission file')
        }),
      ),
    )
  } catch (error) {
    captureHandledError('[firebaseUpload] list submission files')
    // Listing itself failed (offline, permissions, emulator down). The
    // scheduled sweep is the backstop; Reset carries on regardless.
    console.warn(
      `[firebaseUpload] best-effort cleanup skipped for ${submissionFolder(uid, submissionId)}`,
      error,
    )
  }
}

/**
 * Best-effort delete of one uploaded photo, for a photo removed from its
 * draft. Never throws: the object is overwritten if its slot is reused,
 * and metadata.json lists only the photos still in the Submission.
 */
export async function deleteSubmissionPhoto(
  ...cloudStoragePaths: string[]
): Promise<void> {
  if (UPLOADS_MOCK) return
  await Promise.all(
    [...new Set(cloudStoragePaths)].map(async (cloudStoragePath) => {
      try {
        await deleteObject(getSubmissionRef(cloudStoragePath))
      } catch (error) {
        console.warn(
          `[firebaseUpload] best-effort delete failed for ${cloudStoragePath}`,
          error,
        )
        captureHandledError('[firebaseUpload] delete photo')
      }
    }),
  )
}
