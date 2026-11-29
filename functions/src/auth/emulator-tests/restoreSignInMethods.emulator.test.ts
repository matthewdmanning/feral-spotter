/**
 * #400 on the Auth and Firestore emulators: the real sweep with the real
 * Admin SDK adapters, against accounts stripped of every provider the way a
 * modified client's `unlink()` would.
 *
 * What the unit tests cannot show: Admin `updateUser` with `password` really
 * restores the `password` provider (leaving `emailVerified` alone), `email`
 * plus `password` restores a password account whose email unlinking cleared,
 * `providerToLink` with the recorded provider really re-links it, `listUsers`
 * really returns providerless users, and a healthy account is untouched.
 * `listUsers` runs here on its first page only; paging across pages is in the
 * unit test, because the adapter's page size is the Admin maximum of 1000.
 */

import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { requireLoopback } from '../../test-utils/emulator'
import { createRestorePorts } from '../adapters'
import { firestoreSignInMethods } from '../firestoreSignInMethods'
import { restoreMissingSignInMethods } from '../restoreSignInMethods'
import { signInMethodRecord } from '../signInMethods'

const run = `${process.pid}-${Date.now()}`
const uid = (name: string) => `restore-${name}-${run}`
const emailOf = (id: string) => `${id}@example.test`
const emailUid = uid('email')
const passwordUid = uid('password')
const googleUid = uid('google')
const orphanUid = uid('orphan')
const disabledUid = uid('disabled')
const healthyPasswordUid = uid('healthy-password')
const healthyGoogleUid = uid('healthy-google')
const ours = [
  emailUid,
  passwordUid,
  googleUid,
  orphanUid,
  disabledUid,
  healthyPasswordUid,
  healthyGoogleUid,
]
let app: App

const providerIds = async (id: string) =>
  (await getAuth().getUser(id)).providerData.map(({ providerId }) => providerId)

/** Records what a sign-in would, from the account as it is now. */
async function recordNow(id: string) {
  await firestoreSignInMethods.record(
    id,
    signInMethodRecord(await getAuth().getUser(id)),
  )
}

/** The real ports, looking only at this run's accounts. */
function sweepPorts() {
  const ports = createRestorePorts()
  return {
    ...ports,
    listAccounts: async (token?: string) => {
      const page = await ports.listAccounts(token)
      return {
        ...page,
        accounts: page.accounts.filter(({ uid: id }) => ours.includes(id)),
      }
    },
  }
}

const quietLog = () => ({ warn: jest.fn(), error: jest.fn(), info: jest.fn() })

beforeAll(async () => {
  requireLoopback('FIREBASE_AUTH_EMULATOR_HOST')
  requireLoopback('FIRESTORE_EMULATOR_HOST')
  app = initializeApp({ projectId: 'demo-feral-spotter' })
  const auth = getAuth()

  // An account that still has its email but no provider.
  await auth.createUser({
    uid: emailUid,
    email: emailOf(emailUid),
    emailVerified: true,
  })

  // A password account that a client stripped. Unlinking the password
  // provider also clears the user's email: only the record still has it.
  await auth.createUser({
    uid: passwordUid,
    email: emailOf(passwordUid),
    password: 'correct-horse-battery',
  })
  await recordNow(passwordUid)
  await auth.updateUser(passwordUid, { providersToUnlink: ['password'] })

  // A Google-only account with no email, recorded at sign-in, then stripped.
  await auth.createUser({ uid: googleUid })
  await auth.updateUser(googleUid, {
    providerToLink: {
      providerId: 'google.com',
      uid: `g-${googleUid}`,
      displayName: 'Tess',
    },
  })
  await recordNow(googleUid)
  await auth.updateUser(googleUid, { providersToUnlink: ['google.com'] })

  // No email and no record: nothing to restore from.
  await auth.createUser({ uid: orphanUid })
  await auth.updateUser(orphanUid, {
    providerToLink: { providerId: 'google.com', uid: `g-${orphanUid}` },
  })
  await auth.updateUser(orphanUid, { providersToUnlink: ['google.com'] })

  // Disabled by an admin: left as it is.
  await auth.createUser({
    uid: disabledUid,
    email: emailOf(disabledUid),
    disabled: true,
  })

  await auth.createUser({
    uid: healthyPasswordUid,
    email: emailOf(healthyPasswordUid),
    password: 'correct-horse-battery',
  })
  await auth.createUser({ uid: healthyGoogleUid })
  await auth.updateUser(healthyGoogleUid, {
    providerToLink: { providerId: 'google.com', uid: `g-${healthyGoogleUid}` },
  })
})

afterAll(async () => {
  if (!app) {
    return
  }
  await getAuth().deleteUsers(ours)
  await Promise.all(ours.map((id) => firestoreSignInMethods.erase(id)))
  await deleteApp(app)
})

it('starts with the stripped accounts providerless, as a modified client leaves them', async () => {
  for (const id of [emailUid, passwordUid, googleUid, orphanUid, disabledUid]) {
    expect(await providerIds(id)).toEqual([])
  }
  expect((await getAuth().getUser(passwordUid)).email).toBeUndefined()
})

it('restores each stripped account its way, and leaves the rest alone', async () => {
  const log = quietLog()
  const healthyBefore = await getAuth().getUser(healthyPasswordUid)

  const summary = await restoreMissingSignInMethods(sweepPorts(), log)

  expect(summary).toMatchObject({
    checked: ours.length,
    passwordRestored: 2,
    providerRelinked: 1,
    unrecoverable: 1,
    failed: 0,
  })

  // Has an email: a password, and the verification flag as it was.
  const emailUser = await getAuth().getUser(emailUid)
  expect(emailUser.providerData.map(({ providerId }) => providerId)).toEqual([
    'password',
  ])
  expect(emailUser.emailVerified).toBe(true)

  // Lost its email with the password provider: the recorded one comes back.
  const passwordUser = await getAuth().getUser(passwordUid)
  expect(passwordUser.email).toBe(emailOf(passwordUid))
  expect(passwordUser.providerData.map(({ providerId }) => providerId)).toEqual(
    ['password'],
  )

  // No email, a recorded provider: Google is linked again, same identity.
  const googleUser = await getAuth().getUser(googleUid)
  expect(googleUser.providerData).toMatchObject([
    { providerId: 'google.com', uid: `g-${googleUid}`, displayName: 'Tess' },
  ])

  // No email, no record: still providerless, and the warning names the uid.
  expect(await providerIds(orphanUid)).toEqual([])
  expect(log.warn).toHaveBeenCalledTimes(1)
  expect(log.warn.mock.calls[0][0]).toContain(orphanUid)

  // Disabled and healthy accounts are untouched.
  expect(await providerIds(disabledUid)).toEqual([])
  expect(await providerIds(healthyGoogleUid)).toEqual(['google.com'])
  const healthyAfter = await getAuth().getUser(healthyPasswordUid)
  expect(healthyAfter.providerData).toEqual(healthyBefore.providerData)
  expect(healthyAfter.passwordHash).toBe(healthyBefore.passwordHash)
})

it('changes nothing on a second run', async () => {
  const before = (await getAuth().getUser(emailUid)).passwordHash
  const summary = await restoreMissingSignInMethods(sweepPorts(), quietLog())
  expect(summary).toMatchObject({ passwordRestored: 0, providerRelinked: 0 })
  expect((await getAuth().getUser(emailUid)).passwordHash).toBe(before)
})
