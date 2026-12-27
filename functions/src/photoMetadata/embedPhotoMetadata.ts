/**
 * #623: when a Submission's metadata.json lands, write each photo's Sighting
 * metadata into the photo file (embeddedTags.ts). ExifTool edits the XMP in
 * place, so the image data is not re-encoded.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DefaultExiftoolArgs,
  ExifTool,
  type WriteTags,
} from 'exiftool-vendored'
import { getStorage } from 'firebase-admin/storage'
import type { StorageObjectData } from 'firebase-functions/v2/storage'
import type { ReportError } from '../errorReporting'
import {
  MAX_PHOTO_BYTES,
  MAX_RAW_PHOTO_BYTES,
  parseSubmissionObject,
} from '../submissionLayout'
import { parseSubmissionMetadata } from '../uploads/submissionContent'
import {
  buildEmbeddedPhotoTags,
  listSubmissionPhotoPaths,
} from './embeddedTags'

/** Custom metadata naming the metadata.json generation a photo was embedded from. */
export const EMBEDDED_FROM_KEY = 'embedded_metadata_generation'

const CONFIG_PATH = join(__dirname, '../../exiftool/photo-metadata.config')
let exiftool: ExifTool | undefined

/** Use this function to share one ExifTool process that knows the XMP-feral namespace. */
export function openPhotoMetadataTool(): ExifTool {
  exiftool ??= new ExifTool({
    // -config must come before every other argument.
    exiftoolArgs: ['-config', CONFIG_PATH, ...DefaultExiftoolArgs],
  })
  return exiftool
}

const code = (error: unknown) => (error as { code?: unknown } | null)?.code

/**
 * Use this function to read an object that may be gone. A failed run retries
 * for up to 7 days (https://firebase.google.com/docs/functions/retries).
 * Meanwhile the app can delete a Submission or a photo (deleteSubmissionUploads,
 * deleteSubmissionPhoto in src/features/draft-submission/lib/upload/firebaseUpload.ts),
 * and an overwrite removes the old generation
 * (https://firebase.google.com/docs/storage/extend-with-functions). A 404
 * would then fail every retry, so it ends the read instead.
 */
async function readUnlessDeleted<T>(
  read: () => Promise<T>,
): Promise<T | undefined> {
  try {
    return await read()
  } catch (error) {
    if (code(error) === 404) return undefined
    throw error
  }
}

/** Use this function to write the tags into one local file, in place. */
export async function writePhotoTags(
  localPath: string,
  tags: Record<string, unknown>,
): Promise<void> {
  await openPhotoMetadataTool().write(localPath, tags as WriteTags, {
    writeArgs: ['-overwrite_original'],
  })
}

/**
 * Use this function as the metadata.json finalize handler. A photo it skips
 * is reported, since the photo then lacks its metadata.
 */
export async function embedSubmissionPhotoMetadata(
  bucketName: string,
  data: Pick<StorageObjectData, 'name' | 'generation'>,
  reportError: ReportError,
): Promise<void> {
  const object = parseSubmissionObject(data.name)
  if (!object?.isMetadata) return
  const bucket = getStorage().bucket(bucketName)
  // This event's generation: a newer metadata.json has its own event.
  const downloaded = await readUnlessDeleted(() =>
    bucket.file(data.name, { generation: data.generation }).download(),
  )
  if (!downloaded) return
  const [metadataBytes] = downloaded
  const metadata = parseSubmissionMetadata(
    metadataBytes,
    object.uid,
    object.submissionId,
  )
  if (!metadata) return

  const generation = String(data.generation)
  const folder = await mkdtemp(join(tmpdir(), 'embed-'))
  try {
    for (const path of listSubmissionPhotoPaths(metadata)) {
      const file = bucket.file(path)
      const found = await readUnlessDeleted(() => file.getMetadata())
      if (!found) continue
      const [info] = found
      // Event delivery is at least once, so a retry must not rewrite a
      // photo again: https://firebase.google.com/docs/functions/retries
      if (info.metadata?.[EMBEDDED_FROM_KEY] === generation) continue

      const raw = path.endsWith('.dng')
      const limit = raw ? MAX_RAW_PHOTO_BYTES : MAX_PHOTO_BYTES
      const photoBytes = await readUnlessDeleted(() =>
        bucket.file(path, { generation: info.generation }).download(),
      )
      if (!photoBytes) continue
      const [bytes] = photoBytes
      const tags = buildEmbeddedPhotoTags(metadata, path, object)
      // The file name only: the path holds the uid.
      const photo = path.slice(path.lastIndexOf('/') + 1)
      const localPath = join(folder, photo)
      await writeFile(localPath, bytes)
      try {
        await writePhotoTags(localPath, tags)
      } catch (error) {
        // A file ExifTool cannot write stays as uploaded; metadata.json
        // still holds its data.
        await reportError(error, { stage: 'embed_write', photo })
        continue
      }
      const embedded = await readFile(localPath)
      // Past the size cap, validateFinalizedUpload would delete the photo.
      if (embedded.length >= limit) {
        await reportError(new Error('Embedded photo over the size cap'), {
          stage: 'embed_size_cap',
          photo,
        })
        continue
      }
      try {
        await file.save(embedded, {
          resumable: false,
          contentType: info.contentType,
          metadata: {
            metadata: { ...info.metadata, [EMBEDDED_FROM_KEY]: generation },
          },
          // The client may replace or patch the photo meanwhile; never
          // overwrite a generation this run did not read:
          // https://docs.cloud.google.com/storage/docs/request-preconditions
          preconditionOpts: { ifGenerationMatch: Number(info.generation) },
        })
      } catch (error) {
        if (code(error) !== 412) throw error
        // Throw so the event retries against the photo's new generation.
        throw new Error(`[embedPhotoMetadata] ${path} changed; retry`)
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
