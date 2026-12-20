/**
 * Fills local emulators with an Organizations scenario for a development
 * build. Writes go through the same service and store code the deployed API
 * uses, so documents match the real schema. Never point it at a live project:
 * `scripts/seed-organizations-emulator.mjs` refuses non-loopback hosts.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'
import sharp from 'sharp'
import { makePermission } from '../api'
import { DEFAULT_SHARING, type Catalog, type SharingFields } from '../domain'
import { SHARING_DISCLOSURE_VERSION } from '../ledger'
import { readLedger, updateLedger, writeCatalog } from '../store'
import { addComment, setReaction } from '../interactions/store'
import type { ReactionKey } from '../interactions/domain'
import {
  createInvite,
  joinOrganization,
  moderateMembership,
} from '../membership/service'

export interface SeedSighting {
  /** The Submission id under `submissions/{uid}/`. */
  id: string
  latitude: number
  longitude: number
  injured?: boolean
  /** At least one; defaults to one cat with no details. */
  cats?: Record<string, string>[]
  /** Number of generated JPEG photos, 0 to 10. */
  photos?: number
}
export interface SeedShare {
  organizationId: string
  submissionId: string
  anonymous?: boolean
  fields?: Partial<SharingFields>
  name?: string
  phone?: string
}
export interface SeedAccount {
  /** Short handle; the uid is `seed-{key}`. Comments and pins name it. */
  key: string
  email: string
  password: string
  /** The name members see. Required to join an organization. */
  displayName?: string
  sightings?: SeedSighting[]
  memberships?: {
    organizationId: string
    status: 'pending' | 'active' | 'rejected' | 'removed'
  }[]
  shares?: SeedShare[]
}
/** A shared Sighting: its owner's key, organization and Submission id. */
export interface SeedPin {
  owner: string
  organizationId: string
  submissionId: string
}
export interface OrganizationsSeed {
  catalog: Catalog
  accounts: SeedAccount[]
  comments?: { author: string; pin: SeedPin; body: string }[]
  reactions?: { author: string; pin: SeedPin; reaction: ReactionKey }[]
}

export const seedUid = (key: string) => `seed-${key}`
/** The pin id the API gives a shared Sighting (see `sharedSighting`). */
export const seedPinId = ({ owner, organizationId, submissionId }: SeedPin) =>
  createHash('sha256')
    .update(`${seedUid(owner)}/${organizationId}/${submissionId}`)
    .digest('hex')

async function saveSighting(uid: string, sighting: SeedSighting) {
  const bucket = getStorage().bucket()
  const prefix = `submissions/${uid}/${sighting.id}`
  const photoPaths: string[] = []
  for (let index = 0; index < (sighting.photos ?? 0); index++) {
    const path = `${prefix}/photo-${index}.jpg`
    const jpeg = await sharp({
      create: {
        width: 320,
        height: 240,
        channels: 3,
        background: { r: 40 + index * 40, g: 120, b: 160 },
      },
    })
      .jpeg()
      .toBuffer()
    await bucket
      .file(path)
      .save(jpeg, { resumable: false, contentType: 'image/jpeg' })
    photoPaths.push(path)
  }
  await bucket.file(`${prefix}/metadata.json`).save(
    JSON.stringify({
      submission: {
        latitude: sighting.latitude,
        longitude: sighting.longitude,
        report_injured: sighting.injured === true,
      },
      // The server refuses a Sighting without cats.
      cats: sighting.cats?.length ? sighting.cats : [{ local_id: 'seed-cat' }],
      photo_paths: photoPaths,
    }),
    { resumable: false, contentType: 'application/json' },
  )
}

async function setMembership(
  uid: string,
  organizationId: string,
  status: NonNullable<SeedAccount['memberships']>[number]['status'],
) {
  await joinOrganization(uid, await createInvite(organizationId))
  if (status === 'pending') return
  if (status === 'rejected') {
    await moderateMembership(uid, organizationId, 'reject')
    return
  }
  await moderateMembership(uid, organizationId, 'approve')
  if (status === 'removed')
    await moderateMembership(uid, organizationId, 'remove')
}

async function share(
  uid: string,
  email: string,
  catalogVersion: string,
  input: SeedShare,
) {
  const ledger = await readLedger(uid)
  const settings = {
    ...DEFAULT_SHARING,
    fields: { ...DEFAULT_SHARING.fields, ...input.fields },
    name: input.name ?? '',
    phone: input.phone ?? '',
  }
  const anonymous = input.anonymous ?? true
  const request = {
    submissionId: input.submissionId,
    organizationId: input.organizationId,
    catalogVersion,
    epoch: ledger.epochs[input.organizationId] ?? 0,
    anonymous,
    settings,
    contactEmail: email,
    disclosureVersion: SHARING_DISCLOSURE_VERSION,
  } as const
  await updateLedger(
    uid,
    `seed-grant-${input.organizationId}-${input.submissionId}`,
    async () => ({
      type: 'grant',
      organizationId: input.organizationId,
      permission: await makePermission(uid, email, request),
    }),
  )
}

/** Writes the scenario. Run on emulators cleared beforehand. */
export async function seedOrganizations(seed: OrganizationsSeed) {
  await writeCatalog(seed.catalog)
  const keys = new Set(seed.accounts.map((account) => account.key))
  const known = (key: string) => {
    if (!keys.has(key)) throw new Error(`Unknown account key: ${key}`)
    return seedUid(key)
  }
  for (const account of seed.accounts) {
    const uid = seedUid(account.key)
    await getAuth().createUser({
      uid,
      email: account.email,
      password: account.password,
      emailVerified: true,
      ...(account.displayName ? { displayName: account.displayName } : {}),
    })
    for (const sighting of account.sightings ?? [])
      await saveSighting(uid, sighting)
    for (const { organizationId, status } of account.memberships ?? [])
      await setMembership(uid, organizationId, status)
    for (const item of account.shares ?? [])
      await share(uid, account.email, seed.catalog.version, item)
  }
  for (const [index, comment] of (seed.comments ?? []).entries()) {
    known(comment.pin.owner)
    await addComment(
      known(comment.author),
      comment.pin.organizationId,
      seedPinId(comment.pin),
      `seed-comment-${index}`,
      comment.body,
    )
  }
  for (const reaction of seed.reactions ?? []) {
    known(reaction.pin.owner)
    await setReaction(
      known(reaction.author),
      reaction.pin.organizationId,
      seedPinId(reaction.pin),
      reaction.reaction,
      true,
    )
  }
}

/** Named seed scenarios, in the source tree (also when run from lib/). */
export const SEED_SCENARIOS_DIR = existsSync(join(__dirname, 'scenarios'))
  ? join(__dirname, 'scenarios')
  : join(__dirname, '../../../src/organizations/emulator-seed/scenarios')

/**
 * A named scenario (or a path to a .json file) over the scenario it
 * `extends`. Each top-level key replaces the inherited value whole.
 */
export function loadSeed(name: string, seen: string[] = []): OrganizationsSeed {
  if (seen.includes(name)) throw new Error(`Seed "${name}" extends itself`)
  const file = name.endsWith('.json')
    ? isAbsolute(name)
      ? name
      : resolve(name)
    : join(SEED_SCENARIOS_DIR, `${name}.json`)
  if (!existsSync(file)) throw new Error(`No seed scenario: ${name}`)
  const { extends: parent, ...own } = JSON.parse(
    readFileSync(file, 'utf8'),
  ) as Partial<OrganizationsSeed> & { extends?: string }
  // Trusted dev data: a missing key fails when seeding, not here.
  const seed: Partial<OrganizationsSeed> = {
    ...(parent ? loadSeed(parent, [...seen, name]) : {}),
    ...own,
  }
  return seed as OrganizationsSeed
}
