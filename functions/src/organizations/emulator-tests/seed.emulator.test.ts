import { readdirSync } from 'node:fs'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { accountRef, eraseOrganizationData, readLedger } from '../store'
import { readMemberships } from '../membership/store'
import {
  commentPage,
  reactionCounts,
  removeAuthorInteractions,
} from '../interactions/store'
import {
  loadSeed,
  SEED_SCENARIOS_DIR,
  seedOrganizations,
  seedPinId,
  seedUid,
  type OrganizationsSeed,
} from '../emulator-seed/seed'
import { requireLoopback } from '../../test-utils/emulator'

/**
 * Each shipped seed scenario, written through the real service code, reads
 * back as declared. Other files in this lane use their own accounts, so this
 * file erases only `seed-*` accounts and the catalog it wrote.
 */
let app: App
const scenarios = readdirSync(SEED_SCENARIOS_DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace(/\.json$/, ''))
let seeded: OrganizationsSeed | undefined

async function eraseSeed(seed: OrganizationsSeed) {
  for (const { key } of seed.accounts) {
    const uid = seedUid(key)
    await getStorage()
      .bucket()
      .deleteFiles({ prefix: `submissions/${uid}/` })
    await eraseOrganizationData(uid)
    await removeAuthorInteractions(uid)
    // The erasure tombstone would refuse the next seed of this uid.
    await accountRef(uid).delete()
    await getAuth()
      .deleteUser(uid)
      .catch(() => {})
  }
}

beforeAll(() => {
  requireLoopback('FIREBASE_AUTH_EMULATOR_HOST')
  requireLoopback('FIREBASE_STORAGE_EMULATOR_HOST')
  requireLoopback('FIRESTORE_EMULATOR_HOST')
  const projectId = process.env.GCLOUD_PROJECT
  if (!projectId) throw new Error('Run through the repository emulator runner')
  app = initializeApp({
    projectId,
    storageBucket: `${projectId}.firebasestorage.app`,
  })
})
afterEach(async () => {
  if (seeded) await eraseSeed(seeded)
  seeded = undefined
})
// Safe only because the emulator lane runs files serially (--runInBand).
afterAll(async () => {
  if (!app) return
  await getFirestore().doc('organizationCatalog/current').delete()
  for (const doc of (await getFirestore().collection('organizations').get())
    .docs)
    await doc.ref.delete()
  await deleteApp(app)
})

test('every scenario file is found', () => {
  expect(scenarios).toEqual(expect.arrayContaining(['default', 'new-member']))
})

test.each(scenarios)('the %s scenario reads back as declared', async (name) => {
  const seed = loadSeed(name)
  await eraseSeed(seed)
  seeded = seed
  await seedOrganizations(seed)

  for (const account of seed.accounts) {
    const uid = seedUid(account.key)
    await expect(getAuth().getUser(uid)).resolves.toMatchObject({
      email: account.email,
      emailVerified: true,
    })
    const memberships = await readMemberships(uid)
    expect(
      Object.fromEntries(
        Object.entries(memberships).map(([id, { status }]) => [id, status]),
      ),
    ).toEqual(
      Object.fromEntries(
        (account.memberships ?? []).map((item) => [
          item.organizationId,
          item.status,
        ]),
      ),
    )
    const ledger = await readLedger(uid)
    expect(
      ledger.permissions
        .filter((permission) => !permission.revokedAt)
        .map(({ organizationId, submissionId }) => ({
          organizationId,
          submissionId,
        })),
    ).toEqual(
      (account.shares ?? []).map(({ organizationId, submissionId }) => ({
        organizationId,
        submissionId,
      })),
    )
  }

  for (const comment of seed.comments ?? []) {
    const page = await commentPage(
      seedUid(comment.author),
      comment.pin.organizationId,
      seedPinId(comment.pin),
      undefined,
      () => Promise.resolve(null),
    )
    expect(page.comments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ body: comment.body, mine: true }),
      ]),
    )
  }
  for (const reaction of seed.reactions ?? []) {
    const counts = await reactionCounts(
      seedUid(reaction.author),
      seedPinId(reaction.pin),
    )
    expect(counts).toContainEqual(
      expect.objectContaining({ key: reaction.reaction, mine: true }),
    )
  }
})

test('an unknown scenario fails before anything is written', () => {
  expect(() => loadSeed('no-such-scenario')).toThrow(
    'No seed scenario: no-such-scenario',
  )
})
