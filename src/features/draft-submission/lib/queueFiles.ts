/**
 * lib/queueFiles.ts
 * The photo files a queued Sighting owns (#590). They are copied out of the
 * app cache, which the system may empty, into the app's documents.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { Directory, File, Paths } from 'expo-file-system'
import { QUEUE_DIRECTORY } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import type { SubmissionPhoto } from '@/src/shared/types'

const queueFolder = (submissionId: string) =>
  new Directory(Paths.document, QUEUE_DIRECTORY, submissionId)

/**
 * Use this function to give a queued Sighting its own copy of a photo's
 * files. The draft's copies are left for the draft to delete. A file outside
 * the app cache is not the app's to copy, and keeps its uri. Throws when a
 * file that still has to upload is gone.
 */
export async function copyPhotoIntoQueue(
  submissionId: string,
  photo: SubmissionPhoto,
): Promise<SubmissionPhoto> {
  const folder = queueFolder(submissionId)
  const copy = async (uri: string, uploaded: boolean): Promise<string> => {
    if (!uri.startsWith(Paths.cache.uri)) return uri
    const source = new File(uri)
    if (!source.exists) {
      if (uploaded) return uri
      throw new Error(`[queueFiles] photo file is gone: ${photo.local_id}`)
    }
    folder.create({ intermediates: true, idempotent: true })
    const target = new File(folder, `${photo.local_id}-${source.name}`)
    await source.copy(target, { overwrite: true })
    return target.uri
  }
  return {
    ...photo,
    uri: await copy(photo.uri, photo.uploaded),
    ...(photo.raw_uri && {
      raw_uri: await copy(photo.raw_uri, photo.raw_cloud_storage_path != null),
    }),
  }
}

/** Use this function once a queued Sighting no longer needs its files. */
export function deleteQueuedFiles(submissionId: string): void {
  try {
    const folder = queueFolder(submissionId)
    if (folder.exists) folder.delete()
  } catch (error) {
    console.warn('[queueFiles] delete', submissionId, error)
    captureHandledError('[queueFiles] delete')
  }
}

/**
 * Use this function at start-up to delete folders no entry owns: the app
 * died while copying, or right after an entry was sent.
 */
export function sweepQueuedFiles(ownedIds: string[]): void {
  try {
    const root = new Directory(Paths.document, QUEUE_DIRECTORY)
    if (!root.exists) return
    for (const folder of root.list()) {
      if (!ownedIds.includes(folder.name)) folder.delete()
    }
  } catch (error) {
    console.warn('[queueFiles] sweep', error)
    captureHandledError('[queueFiles] sweep')
  }
}
