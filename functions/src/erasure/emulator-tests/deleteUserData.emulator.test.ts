/**
 * #537 on the Auth, Storage and Firestore emulators: the real
 * `handleDeleteUserData` with the real Storage, Firestore and upload
 * admission adapters. Only the analytics eraser is a fake, at its interface.
 *
 * What the unit tests cannot show: the real `deleteFiles` honors the
 * trailing-slash prefix, so deleting one uid's data leaves a uid that starts
 * with the same characters untouched; a late object for a Submission that
 * was admitted before the request is deleted by the finalize path and never
 * backed up, while a Submission admitted afterwards is kept and backed up;
 * and the account (Auth user and consent records) is still there.
 *
 * The Storage emulator ignores `ifGenerationMatch`; the pointer union's
 * serialization is covered by uploads/__tests__/adaptersConcurrency.test.ts.
 */

import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { backupSubmission } from '../../backups/submissionBackup'
import { firestoreConsentDb } from '../../consent/firestoreConsentDb'
import {
  METADATA_FILE_NAME,
  photoFileName,
  submissionPrefix,
  uidKey,
  userPrefix,
} from '../../submissionLayout'
import { requireLoopback } from '../../test-utils/emulator'
import {
  createUploadAdmissionPorts,
  deleteLateErasedUpload,
} from '../../uploads/adapters'
import { handleAdmitPhotoUpload } from '../../uploads/admission'
import { createUserDataDeletionPorts } from '../adapters'
import {
  createFirebaseExportLinkStore,
  exportPrefix,
  exportRecords,
} from '../../export/exportLinkStore'
import { handleDeleteUserData } from '../deleteUserData'

const bucketName = 'demo-feral-erasure.appspot.com'
const backupBucketName = 'demo-feral-erasure-backup.appspot.com'
const run = `${process.pid}-${Date.now()}`
// `prefixUid` is a prefix of `longerUid`: a prefix without its trailing
// slash would delete both.
const prefixUid = `userdata-${run}`
const longerUid = `${prefixUid}x`
const concurrentUid = `concurrent-${run}`
const NOW = 1_800_000_000
let app: App
const erasedPersons: string[][] = []

const metadataJson = JSON.stringify({
  submission: { latitude: 35, longitude: -80 },
  cats: [{ color: 'red' }],
  photo_paths: [],
})

function objectPaths(uid: string): string[] {
  const folder = submissionPrefix(uid, 'sighting')
  return [`${folder}${METADATA_FILE_NAME}`, `${folder}${photoFileName(0)}`]
}

const primary = () => getStorage().bucket(bucketName)
const backupRecord = (uid: string, submissionId: string) =>
  getFirestore()
    .collection('submissionBackupAccounts')
    .doc(uidKey(uid))
    .collection('submissionBackups')
    .doc(submissionId)

/** Write a metadata.json as the app's upload would, and describe it as the trigger event does. */
async function putMetadata(uid: string, submissionId: string) {
  const name = `${submissionPrefix(uid, submissionId)}${METADATA_FILE_NAME}`
  const file = primary().file(name)
  await file.save(metadataJson, {
    resumable: false,
    contentType: 'application/json',
  })
  const [info] = await file.getMetadata()
  return {
    name,
    generation: Number(info.generation),
    size: Buffer.byteLength(metadataJson),
  }
}

async function seedAccount(uid: string): Promise<void> {
  await getAuth().createUser({ uid, email: `${uid}@example.test` })
  const [metadataPath, photoPath] = objectPaths(uid)
  await primary()
    .file(metadataPath)
    .save(metadataJson, { resumable: false, contentType: 'application/json' })
  await primary().file(photoPath).save('x', { resumable: false })
  // A stored Download My Data copy, with its link record (ADR-0010).
  await createFirebaseExportLinkStore({ bucket: bucketName }).create(
    uid,
    metadataJson,
    new Date(),
  )
  await firestoreConsentDb.append(uid, {
    kind: 'analytics',
    granted: true,
    version: 2,
    chosenAt: '2026-11-25T11:00:00.000Z',
    platform: 'android',
    appVersion: '1.0.0',
    basedOnRevision: 0,
    recordedAt: '2026-11-25T11:00:01.000Z',
  })
  await backupSubmission(
    bucketName,
    backupBucketName,
    await objectEvent(metadataPath),
  )
}

async function objectEvent(name: string) {
  const [info] = await primary().file(name).getMetadata()
  return {
    name,
    generation: Number(info.generation),
    size: Number(info.size),
  }
}

async function storedExports(uid: string): Promise<number> {
  const [files] = await primary().getFiles({ prefix: exportPrefix(uid) })
  return files.length + (await exportRecords(uid).get()).size
}

async function storedPaths(uid: string): Promise<string[]> {
  const [files] = await primary().getFiles({ prefix: userPrefix(uid) })
  return files.map((file) => file.name).sort()
}

async function authUserExists(uid: string): Promise<boolean> {
  const { notFound } = await getAuth().getUsers([{ uid }])
  return notFound.length === 0
}

/** Admission without the ID-token round trip: the token is the uid. */
const admit = (uid: string, body: unknown) =>
  handleAdmitPhotoUpload(
    { authorization: `Bearer ${uid}`, body },
    {
      ...createUploadAdmissionPorts(bucketName, () => 'emulator-only-key'),
      verifyIdToken: async (token) => ({
        uid: token,
        email: `${token}@example.test`,
        emailVerified: true,
      }),
    },
  )

const request = (uid: string) => ({
  auth: { uid, token: { auth_time: NOW - 60 } },
  data: {},
})

beforeAll(async () => {
  requireLoopback('FIREBASE_AUTH_EMULATOR_HOST')
  requireLoopback('FIREBASE_STORAGE_EMULATOR_HOST')
  requireLoopback('FIRESTORE_EMULATOR_HOST')
  app = initializeApp({ projectId: 'demo-feral-spotter' })
  await seedAccount(prefixUid)
  await seedAccount(longerUid)
})

afterAll(async () => {
  if (!app) {
    return
  }
  await getStorage().bucket(bucketName).deleteFiles({ force: true })
  await getStorage().bucket(backupBucketName).deleteFiles({ force: true })
  await getAuth().deleteUsers([prefixUid, longerUid, concurrentUid])
  const db = getFirestore()
  for (const uid of [prefixUid, longerUid, concurrentUid]) {
    await db.recursiveDelete(db.collection('consentRecords').doc(uid))
    await db.recursiveDelete(db.collection('dataExports').doc(uid))
  }
  await db.recursiveDelete(db.collection('submissionBackupAccounts'))
  await deleteApp(app)
})

it('deletes the caller’s data, fences what was in flight, and keeps the account and later Submissions', async () => {
  // A Submission still on its way: admitted (a photo grant), nothing stored.
  expect(
    (await admit(prefixUid, { submissionId: 'inflight', slot: 0, raw: false }))
      .status,
  ).toBe(200)
  // The other uid has one too, with the same Submission ID.
  expect(
    (await admit(longerUid, { submissionId: 'inflight', slot: 0, raw: false }))
      .status,
  ).toBe(200)
  expect(
    (await backupRecord(prefixUid, 'sighting').get()).exists &&
      (await backupRecord(longerUid, 'sighting').get()).exists,
  ).toBe(true)
  const consentBefore = await firestoreConsentDb.snapshot(prefixUid)

  const ports = createUserDataDeletionPorts({
    analytics: {
      erasePersons: async (distinctIds) => {
        erasedPersons.push(distinctIds)
      },
    },
    bucket: bucketName,
    backupBucket: backupBucketName,
  })
  await expect(
    handleDeleteUserData(request(prefixUid), ports, NOW),
  ).resolves.toEqual({ deleted: true, analyticsEpoch: 1 })

  expect(await storedPaths(prefixUid)).toEqual([])
  expect((await backupRecord(prefixUid, 'sighting').get()).exists).toBe(false)
  // Stored copies hold the deleted Sightings: they go too.
  expect(await storedExports(prefixUid)).toBe(0)
  // The analytics person of the caller only.
  expect(erasedPersons).toEqual([[prefixUid]])
  // The other uid shares the first's characters; its data survives.
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  expect(await storedExports(longerUid)).toBe(2)
  expect((await backupRecord(longerUid, 'sighting').get()).exists).toBe(true)
  // The account stays: Auth user and consent records, for both uids.
  expect(await authUserExists(prefixUid)).toBe(true)
  expect(await authUserExists(longerUid)).toBe(true)
  // Consent is unchanged: same revision and choices. Only the epoch moved.
  expect(await firestoreConsentDb.snapshot(prefixUid)).toEqual({
    ...consentBefore,
    analyticsEpoch: 1,
  })
  expect(consentBefore.analyticsEpoch).toBe(0)
  expect(await firestoreConsentDb.snapshot(longerUid)).toMatchObject({
    analyticsEpoch: 0,
  })
  expect(await firestoreConsentDb.snapshot(longerUid)).toMatchObject({
    revision: 1,
  })

  // A late metadata.json for the in-flight Submission lands after the
  // request: no backup, and the finalize path deletes it.
  const late = await putMetadata(prefixUid, 'inflight')
  await backupSubmission(bucketName, backupBucketName, late)
  expect((await backupRecord(prefixUid, 'inflight').get()).exists).toBe(false)
  await expect(
    deleteLateErasedUpload(bucketName, late.name, late.generation),
  ).resolves.toBe(true)
  expect(await storedPaths(prefixUid)).toEqual([])

  // A Submission created after the request is kept and backed up. Its grant
  // is refused for the fenced ID only.
  expect(
    (await admit(prefixUid, { submissionId: 'inflight', metadata: true })).body,
  ).toEqual({ error: 'submission_deleted' })
  expect(
    (await admit(prefixUid, { submissionId: 'fresh', metadata: true })).status,
  ).toBe(200)
  const fresh = await putMetadata(prefixUid, 'fresh')
  await expect(
    deleteLateErasedUpload(bucketName, fresh.name, fresh.generation),
  ).resolves.toBe(false)
  await backupSubmission(bucketName, backupBucketName, fresh)
  expect(await storedPaths(prefixUid)).toEqual([fresh.name])
  expect((await backupRecord(prefixUid, 'fresh').get()).data()).toMatchObject({
    metadataJson,
  })

  // A second request finishes without error and deletes what the user has
  // made since, new Submission included.
  await expect(
    handleDeleteUserData(request(prefixUid), ports, NOW),
  ).resolves.toEqual({ deleted: true, analyticsEpoch: 2 })
  expect(await storedPaths(prefixUid)).toEqual([])
  // The second request erases the first epoch's id and the one after it.
  expect(erasedPersons).toEqual([[prefixUid], [prefixUid, `${prefixUid}~1`]])
})

it('keeps a Sighting that lands from another device after the fence, with its backup', async () => {
  // Finding: both sweeps took the whole uid folder, so a Submission admitted
  // after the fence (outside the request) was deleted too.
  await seedAccount(concurrentUid)
  const ports = createUserDataDeletionPorts({
    analytics: { erasePersons: async () => undefined },
    bucket: bucketName,
    backupBucket: backupBucketName,
  })
  let concurrent: Awaited<ReturnType<typeof putMetadata>> | undefined
  const fence = ports.fenceSubmissions
  ports.fenceSubmissions = async (uid) => {
    const ids = await fence(uid)
    // Another device sends a new Sighting right after the fence.
    concurrent = await putMetadata(uid, 'concurrent')
    await backupSubmission(bucketName, backupBucketName, concurrent)
    return ids
  }

  await expect(
    handleDeleteUserData(request(concurrentUid), ports, NOW),
  ).resolves.toMatchObject({ deleted: true })

  expect(await storedPaths(concurrentUid)).toEqual([concurrent!.name])
  expect((await backupRecord(concurrentUid, 'concurrent').get()).exists).toBe(
    true,
  )
  expect((await backupRecord(concurrentUid, 'sighting').get()).exists).toBe(
    false,
  )
})
