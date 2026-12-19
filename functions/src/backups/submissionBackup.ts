import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import type { StorageObjectData } from 'firebase-functions/v2/storage'
import { openFirestore } from '../firestoreDb'
import { validId } from '../organizations/domain'
import {
  MAX_METADATA_BYTES,
  MAX_PHOTO_BYTES,
  parseSubmissionObject,
  uidKey,
} from '../submissionLayout'
import { parseSubmissionMetadata } from '../uploads/submissionContent'
import { renderBackupJpeg, selectBackupCrop } from './crop'

const code = (error: unknown) => (error as { code?: unknown } | null)?.code
const backupPrefix = (uid: string) => `submission-backups/${uidKey(uid)}/`
const account = (uid: string) =>
  openFirestore().collection('submissionBackupAccounts').doc(uidKey(uid))

/**
 * No backup once the account is erasing, or for a Submission whose owner
 * deleted their data (#537): its ID is in `deletedSubmissions`. Any other
 * Submission, including a new one, is still backed up.
 */
function backupStopped(owner: DocumentSnapshot, submissionId: string): boolean {
  if (owner.get('erasing') === true) return true
  const deleted = owner.get('deletedSubmissions') as string[] | undefined
  return deleted?.includes(submissionId) === true
}

export async function backupSubmission(
  sourceBucket: string,
  backupBucket: string,
  data: Pick<StorageObjectData, 'name' | 'generation' | 'size'>,
): Promise<void> {
  const object = parseSubmissionObject(data.name)
  if (
    !object?.isMetadata ||
    !validId(object.submissionId) ||
    data.size >= MAX_METADATA_BYTES
  )
    return
  if (sourceBucket === backupBucket)
    throw new Error('Submission backups require a separate bucket')

  const db = openFirestore()
  const owner = account(object.uid)
  const destination = getStorage().bucket(backupBucket)
  const document = owner
    .collection('submissionBackups')
    .doc(object.submissionId)
  const prefix = `${backupPrefix(object.uid)}${object.submissionId}/`
  const generation = String(data.generation)
  const imagePath = `${prefix}${generation}.jpg`
  const image = destination.file(imagePath)
  if (backupStopped(await owner.get(), object.submissionId)) {
    await image.delete({ ignoreNotFound: true })
    return
  }

  const source = getStorage().bucket(sourceBucket)
  const metadataFile = source.file(data.name, { generation })
  let bytes: Buffer
  try {
    ;[bytes] = await metadataFile.download()
  } catch (error) {
    if (code(error) === 404) return
    throw error
  }
  const metadata = parseSubmissionMetadata(
    bytes,
    object.uid,
    object.submissionId,
  )
  if (!metadata) return

  const crop = selectBackupCrop(metadata.cats, metadata.photo_paths)
  let jpeg: Buffer | undefined
  if (crop) {
    try {
      const [info] = await source.file(crop.path).getMetadata()
      if (
        Number(info.size) < MAX_PHOTO_BYTES &&
        info.generation &&
        info.contentType
      ) {
        const [photo] = await source
          .file(crop.path, { generation: info.generation })
          .download()
        jpeg = await renderBackupJpeg(photo, info.contentType, crop)
      }
    } catch (error) {
      if (code(error) !== 404) throw error
    }
  }

  if (jpeg) {
    try {
      await image.save(jpeg, {
        resumable: false,
        contentType: 'image/jpeg',
        metadata: { cacheControl: 'private, no-store' },
        preconditionOpts: { ifGenerationMatch: 0 },
      })
    } catch (error) {
      if (code(error) !== 412) throw error
    }
  }
  // A previous delivery can have saved this image and failed before writing
  // Firestore, even if a later delivery can no longer read the source photo.
  const hasImage = jpeg != null || (await image.exists())[0]

  const keep = await db.runTransaction(async (transaction) => {
    if (backupStopped(await transaction.get(owner), object.submissionId))
      return false
    const saved = await transaction.get(document)
    const previous = saved.get('sourceGeneration') as string | undefined
    if (previous && BigInt(previous) > BigInt(generation)) return false
    if (previous === generation && (!hasImage || saved.get('image')))
      return true

    transaction.set(document, {
      sourceGeneration: generation,
      metadataJson: bytes.toString('utf8'),
      image: hasImage ? { bucket: backupBucket, path: imagePath } : null,
    })
    return true
  })

  if (!keep) {
    // Account deletion or a newer retry won the transaction. This path
    // identifies only this event's generation.
    await image.delete({ ignoreNotFound: true })
    return
  }

  const [images] = await destination.getFiles({ prefix })
  await Promise.all(
    images.map(async (file) => {
      const version = /^([0-9]+)[.]jpg$/.exec(file.name.slice(prefix.length))
      if (version && BigInt(version[1]) < BigInt(generation))
        await file.delete({ ignoreNotFound: true })
    }),
  )
}

export async function eraseSubmissionBackups(
  bucketName: string,
  uid: string,
): Promise<void> {
  // Keep this data-free marker so late events cannot recreate backups.
  await account(uid).set({ erasing: true })
  await deleteBackupData(bucketName, uid)
}

/**
 * Data deletion (#537): delete the backups of every Submission the account
 * has. The account stays, so a Submission with any other ID is still backed
 * up. The IDs are written first: a late event for one of them is then
 * dropped (`backupStopped`), and one that raced past the check is deleted
 * with the rest.
 */
export async function purgeSubmissionBackups(
  bucketName: string,
  uid: string,
  submissionIds: string[],
): Promise<void> {
  // Merge: an account erasure's marker must survive. arrayUnion: a retry or
  // a second deletion adds to the fence.
  const ids = submissionIds.filter(validId)
  if (ids.length === 0) return
  await account(uid).set(
    { deletedSubmissions: FieldValue.arrayUnion(...ids) },
    { merge: true },
  )
  // Only these Submissions' backups: one admitted after the fence (another
  // device) is outside the request and keeps its backup.
  const destination = getStorage().bucket(bucketName)
  const records = account(uid).collection('submissionBackups')
  for (const id of ids) {
    await destination.deleteFiles({ prefix: `${backupPrefix(uid)}${id}/` })
    await records.doc(id).delete()
  }
}

async function deleteBackupData(bucketName: string, uid: string) {
  await getStorage()
    .bucket(bucketName)
    .deleteFiles({ prefix: backupPrefix(uid) })
  await openFirestore().recursiveDelete(
    account(uid).collection('submissionBackups'),
  )
}
