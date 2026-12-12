/**
 * #433 on the Auth, Storage and Firestore emulators: the real erasure
 * pipeline with the real Admin SDK adapters. Only the email provider and
 * the analytics eraser are faked, at their interfaces.
 *
 * What the unit tests cannot show: the real `deleteFiles` honors the
 * trailing-slash prefix, so erasing a uid leaves a uid that starts with the
 * same characters untouched, and `deleteSightings: false` leaves every
 * Sighting in the bucket while the account itself is gone.
 */

import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { tombstoneKey } from '../../consent/consentRecords'
import { firestoreConsentDb } from '../../consent/firestoreConsentDb'
import { accountRef } from '../../organizations/store'
import {
  METADATA_FILE_NAME,
  photoFileName,
  submissionPrefix,
  uidKey,
  userPrefix,
} from '../../submissionLayout'
import { requireLoopback } from '../../test-utils/emulator'
import { fakeEmailProvider } from '../../test-utils/fakeEmailProvider'
import { createErasurePorts } from '../adapters'
import { eraseAccount, type ErasurePorts } from '../eraseAccount'
import {
  createFirebaseExportLinkStore,
  exportPrefix,
  exportRecords,
} from '../../export/exportLinkStore'

const bucketName = 'demo-feral-erasure.appspot.com'
const backupBucketName = 'demo-feral-erasure-backup.appspot.com'
const run = `${process.pid}-${Date.now()}`
// `prefixUid` is a prefix of `longerUid`: a prefix without its trailing
// slash would erase both.
const prefixUid = `erase-${run}`
const longerUid = `${prefixUid}x`
let app: App

const exportLinks = () => createFirebaseExportLinkStore({ bucket: bucketName })

function emailOf(uid: string): string {
  return `${uid}@example.test`
}

function objectPaths(uid: string): string[] {
  const folder = submissionPrefix(uid, 'sighting')
  return [`${folder}${METADATA_FILE_NAME}`, `${folder}${photoFileName(0)}`]
}

async function seedAccount(uid: string): Promise<void> {
  await getAuth().createUser({ uid, email: emailOf(uid) })
  const bucket = getStorage().bucket(bucketName)
  for (const path of objectPaths(uid)) {
    await bucket.file(path).save('x', { resumable: false })
  }
  // A stored Download My Data copy, with its link record (ADR-0011).
  await exportLinks().create(uid, '{}', new Date())
}

async function storedExports(uid: string): Promise<number> {
  const [files] = await getStorage()
    .bucket(bucketName)
    .getFiles({ prefix: exportPrefix(uid) })
  const records = await exportRecords(uid).get()
  return files.length + records.size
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

/** Real Firebase ports; email and analytics record what they were asked. */
function recordingPorts(): {
  ports: ErasurePorts
  removed: string[]
  erased: string[]
} {
  const removed: string[] = []
  const erased: string[] = []
  return {
    removed,
    erased,
    ports: createErasurePorts({
      email: fakeEmailProvider(async (address) => {
        removed.push(address)
      }),
      analytics: {
        erasePersons: async (distinctIds) => {
          erased.push(...distinctIds)
        },
      },
      bucket: bucketName,
      backupBucket: backupBucketName,
    }),
  }
}

/** Removes the data-free markers erasure leaves behind for each uid. */
async function deleteErasureMarkers(uid: string): Promise<void> {
  const db = getFirestore()
  await db.recursiveDelete(accountRef(uid))
  await db.recursiveDelete(
    db.collection('submissionBackupAccounts').doc(uidKey(uid)),
  )
  await db.recursiveDelete(
    db.collection('consentTombstones').doc(tombstoneKey(uid)),
  )
}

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
  for (const uid of [prefixUid, longerUid]) {
    await deleteErasureMarkers(uid)
  }
  await deleteApp(app)
})

it('deletes only the chosen account and honors the Sightings choice', async () => {
  // The first account already deleted its data once (#537): two ids to erase.
  await firestoreConsentDb.advanceAnalyticsEpoch(prefixUid, 0)
  const first = recordingPorts()
  await eraseAccount(
    { uid: prefixUid, email: emailOf(prefixUid), deleteSightings: true },
    first.ports,
  )

  expect(await storedPaths(prefixUid)).toEqual([])
  // The other uid shares the first's characters; its Sightings survive.
  // Stored copies hold the profile: they go, the other uid's stay.
  expect(await storedExports(prefixUid)).toBe(0)
  expect(await storedExports(longerUid)).toBe(2)
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  expect(await authUserExists(prefixUid)).toBe(false)
  expect(await authUserExists(longerUid)).toBe(true)
  expect(first.removed).toEqual([emailOf(prefixUid)])
  expect(first.erased).toEqual([prefixUid, `${prefixUid}~1`])
  // The epoch went with the consent records.
  expect(await firestoreConsentDb.analyticsEpoch(prefixUid)).toBe(0)

  const second = recordingPorts()
  await eraseAccount(
    { uid: longerUid, email: emailOf(longerUid), deleteSightings: false },
    second.ports,
  )

  // Unchecked box: the account goes, its Sightings stay in the bucket.
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  // Its stored copies go anyway: they hold the account profile.
  expect(await storedExports(longerUid)).toBe(0)
  expect(await authUserExists(longerUid)).toBe(false)
  // Email and analytics go for either choice.
  expect(second.removed).toEqual([emailOf(longerUid)])
  expect(second.erased).toEqual([longerUid])

  // A retry after success finishes without error: already gone is done.
  await eraseAccount(
    { uid: prefixUid, deleteSightings: true },
    recordingPorts().ports,
  )
})
