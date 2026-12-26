/**
 * Admin SDK adapters for the upload admission (#486). Kept apart from
 * index.ts so tests can run them against a fake bucket or the emulators.
 */
import { createHmac } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'
import { openDefaultFirestore } from '../firestoreDb'
import {
  UPLOAD_GRANTS_COLLECTION,
  isStoredPhotoFileName,
  MAX_METADATA_BYTES,
  MAX_PHOTO_BYTES,
  parseSubmissionObject,
  personLedgerPath,
  uidIndexPath,
  userPrefix,
} from '../submissionLayout'
import {
  emptyLedger,
  ERASED_ACCOUNT,
  InvalidTokenError,
  retireUid,
  type AdmissionPorts,
  type PersonIndex,
  type PersonLedger,
  type UploadGrants,
} from './admission'
import { isValidJpeg, parseSubmissionMetadata } from './submissionContent'

const code = (error: unknown) => (error as { code?: unknown } | null)?.code
const LEDGER_WRITE_ATTEMPTS = 6
// Only genuine token/account-state rejections map to 401; IAM and Auth
// outages propagate so Cloud Run logs them as 500 instead of masking them.
const INVALID_TOKEN_CODES = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/session-cookie-expired',
  'auth/session-cookie-revoked',
  'auth/user-disabled',
  'auth/user-not-found',
])

/** Validate the finalized generation before treating it as a submitted object. */
export async function validateFinalizedUpload(
  bucketName: string,
  {
    name,
    generation,
    contentType,
    size,
  }: {
    name: string
    generation: number
    contentType?: string
    size: number
  },
): Promise<boolean> {
  const object = parseSubmissionObject(name)
  if (!object) return true
  const jpeg =
    contentType === 'image/jpeg' &&
    isStoredPhotoFileName(object.fileName) &&
    !object.fileName.endsWith('.dng')
  if (!object.isMetadata && !jpeg) return true

  const file = getStorage().bucket(bucketName).file(name, { generation })
  try {
    const limit = object.isMetadata ? MAX_METADATA_BYTES : MAX_PHOTO_BYTES
    if (size < limit) {
      const [bytes] = await file.download()
      const valid = object.isMetadata
        ? parseSubmissionMetadata(bytes, object.uid, object.submissionId) !==
          null
        : await isValidJpeg(bytes)
      if (valid) return true
    }
    await file.delete({ ignoreNotFound: true })
    return false
  } catch (error) {
    if (code(error) === 404) return false
    throw error
  }
}

interface PersonPointer {
  personId?: string
  erasing?: true
  deleteSightings?: boolean
  /**
   * Submission IDs whose data the account deleted (#537). Admission refuses
   * them and the finalize trigger deletes their late objects. Only grows.
   */
  deletedSubmissions?: string[]
}

function decodePointer(bytes: Buffer): PersonPointer {
  return JSON.parse(bytes.toString()) as PersonPointer
}

/** The uid's pointer, or undefined when it has none. */
async function readPointer(
  bucketName: string,
  uid: string,
): Promise<PersonPointer | undefined> {
  try {
    const [bytes] = await getStorage()
      .bucket(bucketName)
      .file(uidIndexPath(uid))
      .download()
    return decodePointer(bytes)
  } catch (error) {
    if (code(error) === 404) return undefined
    throw error
  }
}

const uploadGrantsDoc = (uid: string) =>
  openDefaultFirestore().collection(UPLOAD_GRANTS_COLLECTION).doc(uid)

/**
 * Use this function to copy one uid's live grants to the document
 * storage.rules reads (#619). No live grant leaves no document.
 */
export async function publishUploadGrants(
  uid: string,
  grants: UploadGrants,
): Promise<void> {
  if (Object.keys(grants).length === 0) await uploadGrantsDoc(uid).delete()
  else await uploadGrantsDoc(uid).set({ grants })
}

function ledgerStore(bucketName: string) {
  const bucket = () => getStorage().bucket(bucketName)
  return {
    read: async (
      personId: string,
    ): Promise<{ value: PersonLedger; generation: number }> => {
      const path = personLedgerPath(personId)
      try {
        const [metadata] = await bucket().file(path).getMetadata()
        const generation = Number(metadata.generation)
        // Read the generation just checked, so the precondition matches it.
        const [bytes] = await bucket().file(path, { generation }).download()
        return {
          value: {
            ...emptyLedger(),
            ...(JSON.parse(bytes.toString()) as Partial<PersonLedger>),
          },
          generation,
        }
      } catch (error) {
        if (code(error) === 404) return { value: emptyLedger(), generation: 0 }
        throw error
      }
    },
    write: async (
      personId: string,
      value: PersonLedger,
      generation: number,
    ): Promise<boolean> => {
      try {
        // ifGenerationMatch 0 means "only if absent".
        await bucket()
          .file(personLedgerPath(personId))
          .save(JSON.stringify(value), {
            resumable: false,
            contentType: 'application/json',
            preconditionOpts: { ifGenerationMatch: generation },
          })
        return true
      } catch (error) {
        if (code(error) === 412) return false
        throw error
      }
    },
  }
}

/** Use this function to build the write-once person index over one bucket. */
export function createPersonIndex(
  bucketName: string,
  identityKey: () => string,
): PersonIndex {
  const bucket = () => getStorage().bucket(bucketName)
  const read = async (path: string) => {
    try {
      const [bytes] = await bucket().file(path).download()
      const pointer = decodePointer(bytes)
      return pointer.erasing ? ERASED_ACCOUNT : pointer.personId
    } catch (error) {
      if (code(error) === 404) return undefined
      throw error
    }
  }
  return {
    read,
    bind: async (path, personId) => {
      try {
        await bucket()
          .file(path)
          .save(JSON.stringify({ personId }), {
            resumable: false,
            contentType: 'application/json',
            preconditionOpts: { ifGenerationMatch: 0 },
          })
        return personId
      } catch (error) {
        if (code(error) !== 412) throw error
        const bound = await read(path)
        if (!bound) throw error
        return bound
      }
    },
    emailKey: (email) =>
      createHmac('sha256', identityKey()).update(email).digest('hex'),
  }
}

/** Use this function to build the admission's ports over one bucket. */
export function createUploadAdmissionPorts(
  bucketName: string,
  identityKey: () => string,
): AdmissionPorts {
  const bucket = () => getStorage().bucket(bucketName)
  const ledgers = ledgerStore(bucketName)
  return {
    verifyIdToken: async (token) => {
      const auth = getAuth()
      let uid: string
      try {
        ;({ uid } = await auth.verifyIdToken(token))
      } catch (error) {
        if (INVALID_TOKEN_CODES.has(String(code(error))))
          throw new InvalidTokenError('invalid_token', { cause: error })
        throw error
      }
      const { email, emailVerified, disabled, customClaims } = await auth
        .getUser(uid)
        .catch((error) => {
          if (code(error) === 'auth/user-not-found')
            throw new InvalidTokenError('user_not_found', { cause: error })
          throw error
        })
      if (disabled) throw new InvalidTokenError('account_disabled')
      return {
        uid,
        email,
        emailVerified,
        allowedTester: customClaims?.allowedTester === true,
      }
    },
    index: createPersonIndex(bucketName, identityKey),
    deletedSubmissions: async (uid) =>
      (await readPointer(bucketName, uid))?.deletedSubmissions ?? [],
    readLedger: ledgers.read,
    writeLedger: ledgers.write,
    listStored: async (uids) => {
      const stored = new Map<string, number>()
      for (const uid of uids) {
        const [files] = await bucket().getFiles({ prefix: userPrefix(uid) })
        for (const file of files)
          stored.set(file.name, Number(file.metadata?.size ?? 0))
      }
      return stored
    },
    publishGrants: publishUploadGrants,
    now: () => Date.now(),
  }
}

/**
 * Mark the UID as erasing before touching its ledger. Keep the person
 * binding until retirement succeeds, so an interrupted erasure can retry.
 */
export async function retireUploadIdentity(
  bucketName: string,
  uid: string,
  sightingsDeleted: boolean,
): Promise<void> {
  const marker = await updateErasurePointer(bucketName, uid, sightingsDeleted)
  if (!marker.personId) return
  const personId = marker.personId
  const ledgers = ledgerStore(bucketName)
  for (let attempt = 0; ; attempt++) {
    const { value, generation } = await ledgers.read(personId)
    // Even an empty ledger must advance its generation to fence a first
    // admission that saw the original pointer and is about to write.
    if (
      await ledgers.write(
        personId,
        retireUid(value, uid, marker.deleteSightings === true),
        generation,
      )
    )
      break
    if (attempt + 1 >= LEDGER_WRITE_ATTEMPTS)
      throw new Error('Concurrent ledger update; retry')
  }
  // The ledger keeps the reservations; storage.rules stop accepting writes.
  await uploadGrantsDoc(uid).delete()
  if (marker.deleteSightings)
    await updateErasurePointer(bucketName, uid, true, true)
}

async function updateErasurePointer(
  bucketName: string,
  uid: string,
  deleteSightings: boolean,
  retirementComplete = false,
): Promise<PersonPointer> {
  const bucket = getStorage().bucket(bucketName)
  const path = uidIndexPath(uid)
  const file = bucket.file(path)
  for (let attempt = 0; attempt < LEDGER_WRITE_ATTEMPTS; attempt++) {
    let generation = 0
    let current: PersonPointer = {}
    try {
      const [metadata] = await file.getMetadata()
      generation = Number(metadata.generation)
      const [bytes] = await bucket.file(path, { generation }).download()
      current = decodePointer(bytes)
    } catch (error) {
      if (code(error) !== 404) throw error
      if (generation !== 0) continue
    }
    const next: PersonPointer = {
      erasing: true,
      personId: retirementComplete ? undefined : current.personId,
      deleteSightings: current.deleteSightings === true || deleteSightings,
      // Erasure does not unfence what the user deleted earlier.
      deletedSubmissions: current.deletedSubmissions,
    }
    try {
      await file.save(JSON.stringify(next), {
        resumable: false,
        contentType: 'application/json',
        preconditionOpts: { ifGenerationMatch: generation },
      })
      return next
    } catch (error) {
      if (code(error) !== 412) throw error
    }
  }
  throw new Error('Concurrent erasure pointer update; retry')
}

/**
 * Data deletion (#537), first step: record every Submission ID the uid has
 * admitted or stored, in the uid's pointer, and return them. From then on
 * admission refuses these IDs and `deleteLateErasedUpload` deletes their
 * late objects. A Submission admitted after this read is not in the fence:
 * it was admitted after the request, so it is kept.
 *
 * An ID counts when it is a key of the person ledger's open grants for the
 * uid, one of the uid's lifetime Submissions in the ledger, or stored under
 * the uid's folder now. The write is a union under a generation
 * precondition, so a retry or a concurrent write loses nothing, and every
 * other pointer field is kept. A uid with no pointer was never admitted:
 * nothing can be in flight, so no pointer is created (a pointer without a
 * person would break its first admission).
 */
export async function fenceSubmissions(
  bucketName: string,
  uid: string,
): Promise<string[]> {
  const bucket = getStorage().bucket(bucketName)
  const path = uidIndexPath(uid)
  const file = bucket.file(path)
  const ledgers = ledgerStore(bucketName)
  for (let attempt = 0; attempt < LEDGER_WRITE_ATTEMPTS; attempt++) {
    let generation = 0
    let current: PersonPointer | undefined
    try {
      const [metadata] = await file.getMetadata()
      generation = Number(metadata.generation)
      const [bytes] = await bucket.file(path, { generation }).download()
      current = decodePointer(bytes)
    } catch (error) {
      if (code(error) !== 404) throw error
      if (generation !== 0) continue
    }

    const ids = new Set(current?.deletedSubmissions)
    if (current?.personId) {
      const { value } = await ledgers.read(current.personId)
      for (const id of Object.keys(value.grants[uid] ?? {})) ids.add(id)
      const owned = `${uid}/`
      for (const key of value.submissions)
        if (key.startsWith(owned)) ids.add(key.slice(owned.length))
    }
    const [files] = await bucket.getFiles({ prefix: userPrefix(uid) })
    for (const { name } of files) {
      const object = parseSubmissionObject(name)
      if (object) ids.add(object.submissionId)
    }

    const fenced = [...ids]
    if (!current || fenced.length === (current.deletedSubmissions?.length ?? 0))
      return fenced
    try {
      await file.save(
        JSON.stringify({ ...current, deletedSubmissions: fenced }),
        {
          resumable: false,
          contentType: 'application/json',
          preconditionOpts: { ifGenerationMatch: generation },
        },
      )
      return fenced
    } catch (error) {
      if (code(error) !== 412) throw error
    }
  }
  throw new Error('Concurrent pointer update; retry')
}

/**
 * Remove an object finalized under a grant that predates account erasure
 * with its Sightings deleted, or for a Submission whose data the account
 * deleted (#537), live or erasing.
 */
export async function deleteLateErasedUpload(
  bucketName: string,
  name: string,
  generation: number,
): Promise<boolean> {
  const object = parseSubmissionObject(name)
  if (!object) return false
  const marker = await readPointer(bucketName, object.uid)
  if (!marker) return false
  const erasedWithSightings = marker.erasing && marker.deleteSightings
  const deletedByUser = marker.deletedSubmissions?.includes(object.submissionId)
  if (!erasedWithSightings && !deletedByUser) return false
  await getStorage()
    .bucket(bucketName)
    .file(name, { generation })
    .delete({ ignoreNotFound: true })
  return true
}
