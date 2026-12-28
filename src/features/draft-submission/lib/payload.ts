/**
 * features/draft-submission/lib/payload.ts
 * Pure data rules for turning a draft into the upload payload and the cache
 * metadata snapshot — tested as data in, data out, no Firebase/alert/
 * navigation. Sits beside draft.ts (which owns teardown, not assembly) per
 * ADR-0006: compatible, not contradictory — this is a read-side module, it
 * never tears anything down.
 *
 * Extracted out of useSubmissionSubmit.ts's handleDone, where these were
 * pure functions of data already in hand but only reachable by running the
 * whole submit flow — architecture review candidate 4 (2026-09-14).
 */
import type { BoundingBox } from '@/src/shared/types/BoundingBox'
import type {
  PhotoTime,
  SubmissionApiPayload,
  SubmissionPhoto,
} from '@/src/shared/types'
import type {
  CacheMetadata,
  CachedPhoto,
} from '@/src/shared/lib/submissionCache'
import type { SubmissionDraft } from '@/src/shared/hooks/useSubmissionStore'
import { parseExifDateTime } from '@/src/shared/utils/libraryPickTime'

/** The draft's `location_source`/`time_source` become the cache's
 * `location_method`/`time_method` — same fact, different spelling in
 * `CacheMetadata` (see submissionCache.ts). Previously hand-written,
 * verbatim, at both the mount-time cache-create site (create/index.tsx) and
 * the submit-time cache-update site (useSubmissionSubmit.ts). */
export function buildCacheMetadata(submission: SubmissionDraft): CacheMetadata {
  return {
    location_method: submission.location_source,
    time_method: submission.time_source,
    address: submission.address,
    manual_time: submission.manual_time,
    captured_at: submission.captured_at,
    latitude: submission.latitude,
    longitude: submission.longitude,
    accuracy: submission.accuracy,
  }
}

/** The part of a draft photo the history row keeps after teardown. */
export function toCachedPhoto(photo: SubmissionPhoto): CachedPhoto {
  return {
    local_id: photo.local_id,
    uri: photo.uri,
    cloud_storage_url: photo.cloud_storage_url,
    captured_at: photo.captured_at,
  }
}

/** #264: box geometry lived only in useBoundingBoxStore's local AsyncStorage
 * — never left the device. Folds it into the cat's upload-payload shape,
 * attaching each box's own cloud_storage_path (not left to the upload
 * naming convention) so a box is recoverable downstream without its image. */
export function foldBoxesIntoCat(
  cat: Omit<SubmissionApiPayload['cats'][number], 'boxes'>,
  boxes: BoundingBox[],
  cloudPathByLocalId: Map<string, string>,
): SubmissionApiPayload['cats'][number] {
  return {
    ...cat,
    boxes: boxes.map(
      ({
        photo_local_id,
        lowerLeftX,
        lowerLeftY,
        upperRightX,
        upperRightY,
      }) => ({
        photo_local_id,
        cloud_storage_path: cloudPathByLocalId.get(photo_local_id),
        lowerLeftX,
        lowerLeftY,
        upperRightX,
        upperRightY,
      }),
    ),
  }
}

/**
 * ADR-0003 (2026-11-24): every photo carries its own time. A camera capture
 * uses its shutter time; a Library pick its own EXIF `DateTime`. A photo
 * with neither takes the user's manual time, else is marked `unknown`.
 * Never another photo's time, never the submit moment.
 */
export function resolvePhotoTime(
  photo: SubmissionPhoto,
  submission: Pick<SubmissionDraft, 'manual_time'>,
): PhotoTime {
  if (photo.captured_at) {
    return { time_source: 'capture', time: photo.captured_at }
  }
  const exifTime = parseExifDateTime(photo.exif?.timestamp)
  if (exifTime) return { time_source: 'exif', time: exifTime }
  if (submission.manual_time) {
    return { time_source: 'manual', time: submission.manual_time }
  }
  return { time_source: 'unknown' }
}

/**
 * Final upload payload. `submission` is passed through whole rather than
 * picked field-by-field: `manual_time`/`latitude`/`longitude`/`accuracy`
 * are already on the wire today (see SubmissionApiPayload's `submission`
 * type) — this preserves that byte-for-byte rather than silently narrowing
 * it, which would be a wire-format change, not a refactor.
 */
export function buildSubmissionPayload(params: {
  submission: SubmissionDraft
  catsWithBoxes: SubmissionApiPayload['cats']
  uploadedPhotos: (SubmissionPhoto & { cloud_storage_path: string })[]
}): SubmissionApiPayload {
  const { submission, catsWithBoxes, uploadedPhotos } = params
  // One Submission location, shared by every photo (ADR 0002).
  const { latitude, longitude } = submission
  const photoLocations =
    latitude != null && longitude != null
      ? uploadedPhotos.map((p) => ({
          path: p.cloud_storage_path,
          latitude,
          longitude,
        }))
      : []
  const photoPairs = uploadedPhotos.flatMap((photo) =>
    photo.raw_cloud_storage_path
      ? [
          {
            jpeg_path: photo.cloud_storage_path,
            dng_path: photo.raw_cloud_storage_path,
          },
        ]
      : [],
  )

  return {
    submission,
    cats: catsWithBoxes,
    photo_paths: uploadedPhotos.map((p) => p.cloud_storage_path),
    photo_ids: uploadedPhotos.map((p) => ({
      path: p.cloud_storage_path,
      photo_id: p.local_id,
    })),
    // ADR-0003 (2026-11-24): the one durable record of each photo's time.
    photo_times: uploadedPhotos.map((p) => ({
      path: p.cloud_storage_path,
      ...resolvePhotoTime(p, submission),
    })),
    ...(photoPairs.length > 0 && { photo_pairs: photoPairs }),
    ...(photoLocations.length > 0 && { photo_locations: photoLocations }),
  }
}
