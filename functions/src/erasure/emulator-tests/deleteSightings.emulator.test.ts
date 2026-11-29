/**
 * #537 on the Auth, Storage and Firestore emulators: the real
 * `handleDeleteSightings` with the real Storage adapter.
 *
 * What the unit tests cannot show: the real `deleteFiles` honors the
 * trailing-slash prefix, so deleting one uid's Sightings leaves a uid that
 * starts with the same characters untouched, and the account (Auth user and
 * consent records) is still there afterwards.
 */

import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { firestoreConsentDb } from '../../consent/firestoreConsentDb'
import {
  METADATA_FILE_NAME,
  photoFileName,
  submissionPrefix,
  userPrefix,
} from '../../submissionLayout'
import { requireLoopback } from '../../test-utils/emulator'
import { createSightingDeletionPorts } from '../adapters'
import { handleDeleteSightings } from '../deleteSightings'

const bucketName = 'demo-feral-erasure.appspot.com'
const backupBucketName = 'demo-feral-erasure-backup.appspot.com'
const run = `${process.pid}-${Date.now()}`
// `prefixUid` is a prefix of `longerUid`: a prefix without its trailing
// slash would delete both.
const prefixUid = `sightings-${run}`
const longerUid = `${prefixUid}x`
const NOW = 1_800_000_000
let app: App

function objectPaths(uid: string): string[] {
  const folder = submissionPrefix(uid, 'sighting')
  return [`${folder}${METADATA_FILE_NAME}`, `${folder}${photoFileName(0)}`]
}

async function seedAccount(uid: string): Promise<void> {
  await getAuth().createUser({ uid, email: `${uid}@example.test` })
  const bucket = getStorage().bucket(bucketName)
  for (const path of objectPaths(uid)) {
    await bucket.file(path).save('x', { resumable: false })
  }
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
}

async function storedPaths(uid: string): Promise<string[]> {
  const [files] = await getStorage()
    .bucket(bucketName)
    .getFiles({ prefix: userPrefix(uid) })
  return files.map((file) => file.name).sort()
}

async function authUserExists(uid: string): Promise<boolean> {
  const { notFound } = await getAuth().getUsers([{ uid }])
  return notFound.length === 0
}

const store = () => createSightingDeletionPorts(bucketName, backupBucketName)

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
  await getAuth().deleteUsers([prefixUid, longerUid])
  const db = getFirestore()
  for (const uid of [prefixUid, longerUid]) {
    await db.recursiveDelete(db.collection('consentRecords').doc(uid))
  }
  // The backups marker the callable's backup delete leaves for each uid.
  await db.recursiveDelete(db.collection('submissionBackupAccounts'))
  await deleteApp(app)
})

it('deletes only the caller’s Sightings and keeps the account', async () => {
  const consentBefore = await firestoreConsentDb.snapshot(prefixUid)

  await expect(
    handleDeleteSightings(request(prefixUid), store(), NOW),
  ).resolves.toEqual({ deleted: true })

  expect(await storedPaths(prefixUid)).toEqual([])
  // The other uid shares the first's characters; its Sightings survive.
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  // The account stays: Auth user and consent records, for both uids.
  expect(await authUserExists(prefixUid)).toBe(true)
  expect(await authUserExists(longerUid)).toBe(true)
  expect(await firestoreConsentDb.snapshot(prefixUid)).toEqual(consentBefore)
  expect(await firestoreConsentDb.snapshot(longerUid)).toMatchObject({
    revision: 1,
  })

  // A retry after success finishes without error: already gone is done.
  await expect(
    handleDeleteSightings(request(prefixUid), store(), NOW),
  ).resolves.toEqual({ deleted: true })
})
