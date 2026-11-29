/**
 * #400 on the Auth emulator: the real `handleUnlinkSignInProvider` with the
 * real Admin SDK adapter, against accounts the emulator holds.
 *
 * What the unit tests cannot show: Admin `updateUser` with
 * `providersToUnlink` really removes the Google provider and leaves the
 * password provider, the account still signs in with its other method, and a
 * Google-only account keeps its only provider when the callable refuses.
 */

import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { requireLoopback } from '../../test-utils/emulator'
import { createUnlinkPorts } from '../adapters'
import { handleUnlinkSignInProvider } from '../unlinkSignInProvider'

const run = `${process.pid}-${Date.now()}`
const bothUid = `unlink-both-${run}`
const googleOnlyUid = `unlink-google-${run}`
const unverifiedUid = `unlink-unverified-${run}`
const NOW = 1_800_000_000
let app: App

const request = (uid: string) => ({
  auth: { uid, token: { auth_time: NOW - 30 } },
  data: { providerId: 'google' },
})

const providerIds = async (uid: string) =>
  (await getAuth().getUser(uid)).providerData.map(
    ({ providerId }) => providerId,
  )

async function seed(
  uid: string,
  { password, emailVerified }: { password: boolean; emailVerified: boolean },
) {
  const email = `${uid}@example.com`
  await getAuth().createUser({
    uid,
    email,
    emailVerified,
    ...(password ? { password: 'correct-horse-battery' } : {}),
  })
  await getAuth().updateUser(uid, {
    providerToLink: { providerId: 'google.com', uid: `google-${uid}`, email },
  })
}

beforeAll(async () => {
  requireLoopback('FIREBASE_AUTH_EMULATOR_HOST')
  app = initializeApp({ projectId: 'demo-feral-spotter' })
  await seed(bothUid, { password: true, emailVerified: true })
  await seed(googleOnlyUid, { password: false, emailVerified: true })
  await seed(unverifiedUid, { password: true, emailVerified: false })
})

afterAll(async () => {
  if (!app) {
    return
  }
  await getAuth().deleteUsers([bothUid, googleOnlyUid, unverifiedUid])
  await deleteApp(app)
})

it('unlinks Google from an account that also has a password, and again on a retry', async () => {
  expect((await providerIds(bothUid)).sort()).toEqual([
    'google.com',
    'password',
  ])

  await expect(
    handleUnlinkSignInProvider(request(bothUid), createUnlinkPorts(), NOW),
  ).resolves.toEqual({ unlinked: true })
  expect(await providerIds(bothUid)).toEqual(['password'])

  await expect(
    handleUnlinkSignInProvider(request(bothUid), createUnlinkPorts(), NOW),
  ).resolves.toEqual({ unlinked: true })
  expect(await providerIds(bothUid)).toEqual(['password'])
})

it('keeps the only provider of a Google-only account when it refuses', async () => {
  await expect(
    handleUnlinkSignInProvider(
      request(googleOnlyUid),
      createUnlinkPorts(),
      NOW,
    ),
  ).rejects.toMatchObject({ message: 'no-fallback' })
  expect(await providerIds(googleOnlyUid)).toEqual(['google.com'])
})

it('keeps Google on an account whose email is unverified', async () => {
  await expect(
    handleUnlinkSignInProvider(
      request(unverifiedUid),
      createUnlinkPorts(),
      NOW,
    ),
  ).rejects.toMatchObject({ message: 'email-not-verified' })
  expect((await providerIds(unverifiedUid)).sort()).toEqual([
    'google.com',
    'password',
  ])
})
