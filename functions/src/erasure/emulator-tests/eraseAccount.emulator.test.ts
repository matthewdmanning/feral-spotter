/**
 * #433 on the Auth, Storage and Firestore emulators: the real erasure
 * pipeline with the real Admin SDK adapters. Only the email provider and
 * the analytics eraser are faked, at their interfaces.
 *
 * What the unit tests cannot show: the real `deleteFiles` honours the
 * trailing-slash prefix, so erasing a uid leaves a uid that starts with the
 * same characters untouched, and `deleteSightings: false` leaves every
 * Sighting in the bucket while the account itself is gone.
 */
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'
import { firestoreConsentDb } from '../../consent/firestoreConsentDb'
import { retireConsentRecords } from '../../consent/consentRecords'
import type { EmailListProvider } from '../../email/EmailListProvider'
import { submissionPrefix, userPrefix } from '../../submissionLayout'
import { authAccountStore, createStorageSubmissionStore } from '../adapters'
import { eraseAccount, type ErasurePorts } from '../eraseAccount'

const bucketName = 'demo-feral-erasure.appspot.com'
const backupBucketName = 'demo-feral-erasure-backup.appspot.com'
const run = `${process.pid}-${Date.now()}`
// `prefixUid` is a prefix of `longerUid`: a prefix without its trailing
// slash would erase both.
const prefixUid = `erase-${run}`
const longerUid = `${prefixUid}x`
let app: App

function requireLoopback(name: string): void {
  const value = process.env[name]
  const url = value
    ? new URL(value.includes('://') ? value : `http://${value}`)
    : null
  if (!url || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error(`${name} must point to a local emulator`)
}

function objectPaths(uid: string): string[] {
  const folder = submissionPrefix(uid, 'sighting')
  return [`${folder}metadata.json`, `${folder}photo-0.jpg`]
}

async function seedAccount(uid: string): Promise<void> {
  await getAuth().createUser({ uid, email: `${uid}@example.test` })
  const bucket = getStorage().bucket(bucketName)
  for (const path of objectPaths(uid))
    await bucket.file(path).save('x', { resumable: false })
}

async function storedPaths(uid: string): Promise<string[]> {
  const [files] = await getStorage()
    .bucket(bucketName)
    .getFiles({ prefix: userPrefix(uid) })
  return files.map((file) => file.name).sort()
}

async function authUserExists(uid: string): Promise<boolean> {
  try {
    await getAuth().getUser(uid)
    return true
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/user-not-found')
      return false
    throw error
  }
}

function ports(): {
  ports: ErasurePorts
  removed: string[]
  erased: string[]
} {
  const removed: string[] = []
  const erased: string[] = []
  const email: EmailListProvider = {
    subscribe: async () => {},
    unsubscribe: async () => {},
    remove: async (address) => {
      removed.push(address)
    },
  }
  return {
    removed,
    erased,
    ports: {
      email,
      analytics: {
        erasePerson: async (distinctId) => {
          erased.push(distinctId)
        },
      },
      submissions: createStorageSubmissionStore(bucketName, backupBucketName),
      consents: {
        retire: (uid) => retireConsentRecords(uid, firestoreConsentDb),
      },
      accounts: authAccountStore,
    },
  }
}

beforeAll(async () => {
  for (const name of [
    'FIREBASE_AUTH_EMULATOR_HOST',
    'FIREBASE_STORAGE_EMULATOR_HOST',
    'FIRESTORE_EMULATOR_HOST',
  ])
    requireLoopback(name)
  app = initializeApp({ projectId: 'demo-feral-spotter' })
  await seedAccount(prefixUid)
  await seedAccount(longerUid)
})

afterAll(async () => {
  if (!app) return
  const bucket = getStorage().bucket(bucketName)
  await bucket.deleteFiles({ force: true })
  await deleteApp(app)
})

it('deletes only the chosen account and honours the Sightings choice', async () => {
  const first = ports()
  await eraseAccount(
    {
      uid: prefixUid,
      email: `${prefixUid}@example.test`,
      deleteSightings: true,
    },
    first.ports,
  )

  expect(await storedPaths(prefixUid)).toEqual([])
  // The other uid shares the first's characters; its Sightings survive.
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  expect(await authUserExists(prefixUid)).toBe(false)
  expect(await authUserExists(longerUid)).toBe(true)
  expect(first.removed).toEqual([`${prefixUid}@example.test`])
  expect(first.erased).toEqual([prefixUid])

  const second = ports()
  await eraseAccount(
    {
      uid: longerUid,
      email: `${longerUid}@example.test`,
      deleteSightings: false,
    },
    second.ports,
  )

  // Unchecked box: the account goes, its Sightings stay in the bucket.
  expect(await storedPaths(longerUid)).toEqual(objectPaths(longerUid).sort())
  expect(await authUserExists(longerUid)).toBe(false)
  // Email and analytics go for either choice.
  expect(second.removed).toEqual([`${longerUid}@example.test`])
  expect(second.erased).toEqual([longerUid])

  // A retry after success finishes without error: already gone is done.
  await eraseAccount({ uid: prefixUid, deleteSightings: true }, ports().ports)
})
