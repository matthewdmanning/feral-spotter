/**
 * Download My Data on the Auth, Storage and Firestore emulators: the real
 * `handleExportUserData` with the real adapters.
 *
 * What the unit tests cannot show: the Storage listing honors the
 * trailing-slash prefix, so a uid that starts with the caller's characters
 * is not exported; metadata.json is parsed into the copy; photos are listed
 * by name and size, never with their bytes; and the consent history comes
 * from the real Firestore layout.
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
} from '../../submissionLayout'
import { requireLoopback } from '../../test-utils/emulator'
import { createDataExportPorts } from '../adapters'
import { handleExportUserData } from '../exportUserData'

const bucketName = 'demo-feral-export.appspot.com'
const run = `${process.pid}-${Date.now()}`
// `callerUid` is a prefix of `longerUid`: a prefix without its trailing
// slash would export both.
const callerUid = `export-${run}`
const longerUid = `${callerUid}x`
const PHOTO_BYTES = 'not-really-a-jpeg'
let app: App

const metadataFor = (uid: string) => ({
  submission: { latitude: 35, longitude: -80 },
  cats: [{ color: uid }],
})

async function seed(uid: string): Promise<void> {
  await getAuth().createUser({ uid, email: `${uid}@example.test` })
  const folder = submissionPrefix(uid, 'sighting')
  const bucket = getStorage().bucket(bucketName)
  await bucket
    .file(`${folder}${METADATA_FILE_NAME}`)
    .save(JSON.stringify(metadataFor(uid)), {
      resumable: false,
      contentType: 'application/json',
    })
  await bucket
    .file(`${folder}${photoFileName(0)}`)
    .save(PHOTO_BYTES, { resumable: false, contentType: 'image/jpeg' })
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

beforeAll(async () => {
  requireLoopback('FIREBASE_AUTH_EMULATOR_HOST')
  requireLoopback('FIREBASE_STORAGE_EMULATOR_HOST')
  requireLoopback('FIRESTORE_EMULATOR_HOST')
  app = initializeApp({ projectId: 'demo-feral-spotter' })
  await seed(callerUid)
  await seed(longerUid)
})

afterAll(async () => {
  if (!app) return
  await getStorage().bucket(bucketName).deleteFiles({ force: true })
  await getAuth().deleteUsers([callerUid, longerUid])
  const db = getFirestore()
  for (const uid of [callerUid, longerUid])
    await db.recursiveDelete(db.collection('consentRecords').doc(uid))
  await deleteApp(app)
})

it('exports the caller’s own records, lists photos without their bytes', async () => {
  const result = await handleExportUserData(
    { auth: { uid: callerUid, token: {} }, data: {} },
    createDataExportPorts({ bucket: bucketName }),
  )

  expect(result.account).toMatchObject({
    uid: callerUid,
    email: `${callerUid}@example.test`,
  })
  expect(result.sightings).toEqual([
    {
      submissionId: 'sighting',
      metadata: metadataFor(callerUid),
      photos: [
        expect.objectContaining({
          fileName: photoFileName(0),
          contentType: 'image/jpeg',
          bytes: Buffer.byteLength(PHOTO_BYTES),
        }),
      ],
    },
  ])
  expect(JSON.stringify(result)).not.toContain(PHOTO_BYTES)
  expect(JSON.stringify(result)).not.toContain(longerUid)
  expect(result.consent.history).toEqual([
    expect.objectContaining({ kind: 'analytics', granted: true }),
  ])
  expect(result.organizations).toEqual({
    memberships: [],
    sharingPermissions: [],
    comments: [],
    reactions: [],
  })
})
