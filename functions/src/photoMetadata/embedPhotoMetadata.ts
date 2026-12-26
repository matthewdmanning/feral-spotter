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
import sharp from 'sharp'
import {
  MAX_PHOTO_BYTES,
  MAX_RAW_PHOTO_BYTES,
  parseSubmissionObject,
} from '../submissionLayout'
import { parseSubmissionMetadata } from '../uploads/submissionContent'
import {
  buildEmbeddedPhotoTags,
  listSubmissionPhotoPaths,
  type DisplayedSize,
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

/** Use this function to write the tags into one local file, in place. */
export async function writePhotoTags(
  localPath: string,
  tags: Record<string, unknown>,
): Promise<void> {
  await openPhotoMetadataTool().write(localPath, tags as WriteTags, {
    writeArgs: ['-overwrite_original'],
  })
}

async function readDisplayedSize(
  bytes: Buffer,
): Promise<DisplayedSize | undefined> {
  try {
    const { autoOrient } = await sharp(bytes).metadata()
    return { width: autoOrient.width, height: autoOrient.height }
  } catch {
    // HEIC under a .jpg name, for one, may not decode here. Regions stay
    // normalized, so they are still correct without the size.
    return undefined
  }
}

/** Use this function as the metadata.json finalize handler. */
export async function embedSubmissionPhotoMetadata(
  bucketName: string,
  data: Pick<StorageObjectData, 'name' | 'generation'>,
): Promise<void> {
  const object = parseSubmissionObject(data.name)
  if (!object?.isMetadata) return
  const bucket = getStorage().bucket(bucketName)
  let metadataBytes: Buffer
  try {
    ;[metadataBytes] = await bucket
      .file(data.name, { generation: data.generation })
      .download()
  } catch (error) {
    // A newer metadata.json replaced this one; its own event embeds.
    if (code(error) === 404) return
    throw error
  }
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
      let info
      try {
        ;[info] = await file.getMetadata()
      } catch (error) {
        if (code(error) === 404) continue
        throw error
      }
      // Event delivery is at least once, so a retry must not rewrite a
      // photo again: https://firebase.google.com/docs/functions/retries
      if (info.metadata?.[EMBEDDED_FROM_KEY] === generation) continue

      const raw = path.endsWith('.dng')
      const limit = raw ? MAX_RAW_PHOTO_BYTES : MAX_PHOTO_BYTES
      const [bytes] = await bucket
        .file(path, { generation: info.generation })
        .download()
        .catch((error: unknown) => {
          if (code(error) === 404) return [undefined]
          throw error
        })
      if (!bytes) continue
      const tags = buildEmbeddedPhotoTags(
        metadata,
        path,
        object,
        raw ? undefined : await readDisplayedSize(bytes),
      )
      const localPath = join(folder, path.slice(path.lastIndexOf('/') + 1))
      await writeFile(localPath, bytes)
      try {
        await writePhotoTags(localPath, tags)
      } catch (error) {
        // A file ExifTool cannot write stays as uploaded; metadata.json
        // still holds its data.
        console.error('[embedPhotoMetadata] write failed', path, error)
        continue
      }
      const embedded = await readFile(localPath)
      // Past the size cap, validateFinalizedUpload would delete the photo.
      if (embedded.length >= limit) {
        console.warn('[embedPhotoMetadata] over the size cap', path)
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
