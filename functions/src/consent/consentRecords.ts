/**
 * Consent records (ADR-0009): proof of each consent choice an account made,
 * plus its current choices so a new device or reinstall need not ask again.
 * Firestore is server-only (ADR-0008); this is the one entrypoint.
 *
 * On account erasure the records shrink to a pseudonymous tombstone, kept
 * CONSENT_TOMBSTONE_RETENTION_DAYS to defend a claim (GDPR Art. 17(3)(e)),
 * then deleted by Firestore TTL.
 */

import { createHash } from 'node:crypto'

export const DEVICE_PERMISSION_KINDS = [
  'device_camera',
  'device_location',
  'device_photo_library',
  'device_gallery_save',
] as const

export type DevicePermissionKind = (typeof DEVICE_PERMISSION_KINDS)[number]
export interface PermissionObservation {
  id: string
  installationId: string
  source: 'baseline' | 'change' | 'request'
  status: string
}

export const CONSENT_KINDS = [
  'data_collection',
  'analytics',
  'email_updates',
] as const
type AccountConsentKind = (typeof CONSENT_KINDS)[number]
export type ConsentKind = AccountConsentKind | DevicePermissionKind

/** Three years: a common limitation period for a consent dispute. */
export const CONSENT_TOMBSTONE_RETENTION_DAYS = 3 * 365

/** One choice as the client reports it. */
export interface ConsentChoice {
  kind: ConsentKind
  granted: boolean
  /** Disclosure version the user saw (app CONSENT_VERSION). */
  version: number
  /** When the user chose, on the device clock (ISO 8601). */
  chosenAt: string
  platform: string
  appVersion: string
  /**
   * The server revision the device had seen when the user chose. Orders
   * choices without trusting device clocks (see nextCurrentChoice).
   */
  basedOnRevision: number
  observation?: PermissionObservation
}

/** A stored choice: the client's report plus the server's receipt time. */
export interface ConsentEvent extends ConsentChoice {
  recordedAt: string
}

/** A current choice: the event's fields plus the revision that applied it. */
export type CurrentChoice = Pick<
  ConsentEvent,
  'granted' | 'version' | 'chosenAt'
> & { revision: number }

/** How the account left the Box Annotation Tutorial (#600). */
export const TUTORIAL_STATUSES = ['skipped', 'completed'] as const
export type TutorialStatus = (typeof TUTORIAL_STATUSES)[number]

/**
 * Current choices, one field per kind, plus the account's revision: a
 * server counter raised by every recorded choice. `analyticsEpoch` (#537) is
 * not a choice and never raises the revision: it counts the account's
 * deletions of its analytics data (0 when none). `tutorialStatus` (#600) is
 * an account setting, not a choice either.
 */
export type ConsentSnapshot = Partial<
  Record<AccountConsentKind, CurrentChoice>
> & {
  revision?: number
  analyticsEpoch?: number
  tutorialStatus?: TutorialStatus
}

/**
 * Whether a newly recorded choice becomes current. Device clocks are
 * evidence only, never the order: a device whose clock runs ahead must not
 * keep a stale grant over a later revocation. A revocation always becomes
 * current. A grant replaces a revocation only when its device had already
 * seen that revocation (based on its revision or later); otherwise it is
 * history and the user is asked again.
 */
export function nextCurrentChoice(
  previous: CurrentChoice | undefined,
  event: Pick<ConsentEvent, 'granted' | 'basedOnRevision'>,
): boolean {
  if (!previous || !event.granted || previous.granted) return true
  return event.basedOnRevision >= previous.revision
}

/** What survives erasure: no uid, email, platform or app version. */
export interface ConsentTombstone {
  events: Pick<
    ConsentEvent,
    'kind' | 'granted' | 'version' | 'chosenAt' | 'recordedAt'
  >[]
  erasedAt: string
  /** Firestore TTL field: the tombstone is deleted after this. */
  expireAt: Date
}

export interface ConsentRecordDb {
  /**
   * Append, raise the revision and update current choices atomically.
   * Resolves the account's revision; null when erasure has begun.
   */
  append(uid: string, event: ConsentEvent): Promise<number | null>
  snapshot(uid: string): Promise<ConsentSnapshot>
  /** The account's analytics epoch (#537); 0 when it never advanced. */
  analyticsEpoch(uid: string): Promise<number>
  /**
   * Atomically set the epoch to max(current, from + 1) and resolve it.
   * Not a consent revision. After erasure has begun nothing is written and
   * `from + 1` resolves: the account's records are gone.
   */
  advanceAnalyticsEpoch(uid: string, from: number): Promise<number>
  /**
   * Save the account's Tutorial status. Not a consent choice: no event and no
   * revision. False, with nothing written, once erasure has begun.
   */
  setTutorialStatus(uid: string, status: TutorialStatus): Promise<boolean>
  events(uid: string): Promise<ConsentEvent[]>
  tombstone(key: string): Promise<Omit<ConsentTombstone, 'events'> | null>
  /** Block new writes before reading events to retire. */
  beginRetirement(key: string, tombstone: ConsentTombstone): Promise<Date>
  /** Retain the minimal events, then delete the account's events and snapshot. */
  retire(uid: string, key: string, tombstone: ConsentTombstone): Promise<void>
}

/** Pseudonymous key: the same uid always maps to it; it names no one. */
export function tombstoneKey(uid: string): string {
  return createHash('sha256').update(`consent:${uid}`).digest('hex')
}

const MAX_TEXT = 64

function text(value: unknown): string | null {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_TEXT
    ? value
    : null
}

/**
 * The status grammar of a device permission observation: a base word, then up
 * to three detail words, joined by ":". The app builds it from the same word
 * lists (src/features/permissions/lib/permissionHistory.ts); a word added in
 * one place and not the other fails a test, not a user's record.
 */
export const PERMISSION_STATUS_BASES = [
  'authorized',
  'granted',
  'denied',
  'restricted',
  'undetermined',
  'not-determined',
] as const
export const PERMISSION_STATUS_DETAILS = [
  'fine',
  'coarse',
  'full',
  'reduced',
  'limited',
  'all',
  'none',
  'unknown',
  'unknown-scope',
  'whenInUse',
  'always',
  'askable',
  'blocked',
] as const

export function isPermissionStatus(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const [base, ...details] = value.split(':')
  return (
    (PERMISSION_STATUS_BASES as readonly string[]).includes(base) &&
    details.length <= 3 &&
    details.every((detail) =>
      (PERMISSION_STATUS_DETAILS as readonly string[]).includes(detail),
    )
  )
}

function parsePermissionObservation(
  value: unknown,
): PermissionObservation | undefined {
  if (!value || typeof value !== 'object') return
  const { id, installationId, source, status } = value as Record<
    string,
    unknown
  >
  if (
    typeof id === 'string' &&
    /^[a-f0-9-]{36}$/.test(id) &&
    typeof installationId === 'string' &&
    /^[a-f0-9-]{36}$/.test(installationId) &&
    (source === 'baseline' || source === 'change' || source === 'request') &&
    isPermissionStatus(status)
  )
    return { id, installationId, source, status }
}

/** The request body as a choice, or null when any field is invalid. */
export function parseConsentChoice(body: unknown): ConsentChoice | null {
  const b = (body ?? {}) as Record<string, unknown>
  const deviceKind = DEVICE_PERMISSION_KINDS.find((kind) => kind === b.kind)
  const kind = deviceKind ?? CONSENT_KINDS.find((kind) => kind === b.kind)
  const observation = deviceKind
    ? parsePermissionObservation(b.observation)
    : undefined
  const chosenAt = text(b.chosenAt)
  const platform = text(b.platform)
  const appVersion = text(b.appVersion)
  if (
    !kind ||
    (deviceKind && !observation) ||
    typeof b.granted !== 'boolean' ||
    typeof b.version !== 'number' ||
    !Number.isInteger(b.version) ||
    b.version < 0 ||
    !chosenAt ||
    Number.isNaN(Date.parse(chosenAt)) ||
    !platform ||
    !appVersion ||
    typeof b.basedOnRevision !== 'number' ||
    !Number.isInteger(b.basedOnRevision) ||
    b.basedOnRevision < 0
  ) {
    return null
  }
  return {
    kind,
    granted: b.granted,
    version: b.version,
    chosenAt: new Date(chosenAt).toISOString(),
    platform,
    appVersion,
    basedOnRevision: b.basedOnRevision,
    ...(observation && { observation }),
  }
}

export interface ConsentRequest {
  method: string
  authorization: string | undefined
  body: unknown
}

export interface ConsentResponse {
  status: number
  body?: ConsentSnapshot | { revision: number }
}

/**
 * GET: the caller's current choices. POST: record one choice, or save the
 * Tutorial status (`{ tutorialStatus }`). The uid comes from the verified ID
 * token only. An erased account's leftover token is
 * refused (410), so an in-flight request cannot recreate its records.
 */
export async function handleConsentRecords(
  { method, authorization, body }: ConsentRequest,
  db: ConsentRecordDb,
  verifyIdToken: (token: string) => Promise<{ uid: string }>,
  now: () => Date = () => new Date(),
): Promise<ConsentResponse> {
  if (method !== 'GET' && method !== 'POST') return { status: 405 }
  const token = authorization?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return { status: 401 }
  let uid: string
  try {
    uid = (await verifyIdToken(token)).uid
  } catch {
    return { status: 401 }
  }
  if (await db.tombstone(tombstoneKey(uid))) return { status: 410 }

  if (method === 'GET') return { status: 200, body: await db.snapshot(uid) }

  const rawBody = body as Record<string, unknown> | null | undefined
  const hasTutorialStatus =
    rawBody != null &&
    typeof rawBody === 'object' &&
    'tutorialStatus' in rawBody &&
    rawBody.tutorialStatus !== undefined
  const tutorialStatus = TUTORIAL_STATUSES.find(
    (status) => status === rawBody?.tutorialStatus,
  )
  if (hasTutorialStatus) {
    if (!tutorialStatus || 'kind' in rawBody) return { status: 400 }
    const saved = await db.setTutorialStatus(uid, tutorialStatus)
    return { status: saved ? 204 : 410 }
  }

  const choice = parseConsentChoice(body)
  if (!choice) return { status: 400 }
  const revision = await db.append(uid, {
    ...choice,
    recordedAt: now().toISOString(),
  })
  return revision === null
    ? { status: 410 }
    : { status: 200, body: { revision } }
}

/** Block new writes, retain proof, then remove the live account records. */
export async function retireConsentRecords(
  uid: string,
  db: ConsentRecordDb,
  now: Date = new Date(),
): Promise<void> {
  const key = tombstoneKey(uid)
  const expireAt = new Date(now)
  expireAt.setUTCDate(expireAt.getUTCDate() + CONSENT_TOMBSTONE_RETENTION_DAYS)
  const marker = { events: [], erasedAt: now.toISOString(), expireAt }
  const retentionDeadline = await db.beginRetirement(key, marker)

  const events = await db.events(uid)
  await db.retire(uid, key, {
    ...marker,
    expireAt: retentionDeadline,
    events: events
      .filter((event) => !event.observation)
      .map(({ kind, granted, version, chosenAt, recordedAt }) => ({
        kind,
        granted,
        version,
        chosenAt,
        recordedAt,
      })),
  })
}
