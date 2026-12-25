/**
 * lib/upload/photoFileProblem.ts
 * Why a photo's own file can never upload, so that the Sightings screen does
 * not promise a retry that cannot work. Asked only after an upload failed:
 * a file that did upload is never held back by this.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { File } from 'expo-file-system'
import {
  MAX_PHOTO_BYTES,
  MAX_RAW_PHOTO_BYTES,
} from '@/src/shared/config/submissionLimits'
import type { SubmissionPhoto } from '@/src/shared/types'

/** Keys of `uploadRefusedCopy`, beside the server's own reasons. */
export type PhotoFileProblem = 'photo_file_missing' | 'photo_too_large'

function problemOf(uri: string, maxBytes: number): PhotoFileProblem | null {
  // Another scheme (a system photo library) cannot be checked as a file.
  if (!uri.startsWith('file://')) return null
  const file = new File(uri)
  if (!file.exists) return 'photo_file_missing'
  return file.size >= maxBytes ? 'photo_too_large' : null
}

/** The first problem among the files that still have to upload. */
export function photoFileProblem(
  photo: SubmissionPhoto,
): PhotoFileProblem | undefined {
  const jpegPending = !photo.uploaded || photo.cloud_storage_path == null
  const pendingRaw =
    photo.raw_cloud_storage_path == null ? photo.raw_uri : undefined
  try {
    return (
      (jpegPending && problemOf(photo.uri, MAX_PHOTO_BYTES)) ||
      (pendingRaw && problemOf(pendingRaw, MAX_RAW_PHOTO_BYTES)) ||
      undefined
    )
  } catch {
    captureHandledError('[photoFileProblem]')
    return undefined
  }
}
