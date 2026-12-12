/**
 * The callable behind Settings → Download My Data: a link to one JSON copy
 * of what the server holds about the caller (ADR-0011). The caller is the
 * account exported: the uid comes from the verified token, never from the
 * request.
 *
 * Photo bytes are left out. Each photo is listed by name, type and size, so
 * the copy says what is stored without shipping the images.
 */

import { HttpsError } from 'firebase-functions/v2/https'
import type { ConsentEvent, ConsentSnapshot } from '../consent/consentRecords'
import type { DeleteAccountRequest } from '../erasure/deleteAccount'
import type { ExportLink, ExportLinkStore } from './exportLinks'

/** Bumped when a field is renamed or removed; adding one keeps it. */
export const EXPORT_FORMAT_VERSION = 1

export interface ExportedAccount {
  uid: string
  email: string | null
  emailVerified: boolean
  displayName: string | null
  signInMethods: string[]
  createdAt: string | null
  lastSignInAt: string | null
}

export interface ExportedPhoto {
  fileName: string
  contentType: string | null
  bytes: number | null
  storedAt: string | null
}

export interface ExportedSubmission {
  submissionId: string
  /** The Sighting's metadata.json as stored; null when absent or unreadable. */
  metadata: unknown
  photos: ExportedPhoto[]
}

export interface ExportedOrganizations {
  memberships: unknown[]
  sharingPermissions: unknown[]
  comments: {
    organizationId: string
    pinId: string
    body: string
    createdAt: string
  }[]
  reactions: { organizationId: string; pinId: string; key: string }[]
}

export interface DataExportPorts {
  account(uid: string): Promise<ExportedAccount>
  consent(
    uid: string,
  ): Promise<{ current: ConsentSnapshot; history: ConsentEvent[] }>
  submissions(uid: string): Promise<ExportedSubmission[]>
  organizations(uid: string): Promise<ExportedOrganizations>
}

export interface UserDataExport {
  formatVersion: number
  exportedAt: string
  account: ExportedAccount
  consent: { current: ConsentSnapshot; history: ConsentEvent[] }
  sightings: ExportedSubmission[]
  organizations: ExportedOrganizations
}

/** Same request shape as `deleteAccount`; the data is ignored. */
export type ExportUserDataRequest = DeleteAccountRequest

/**
 * Read-only, so any signed-in caller may run it at any time; no recent
 * sign-in is needed. A caller whose copy is still live gets a fresh link to
 * it, so repeated taps within a day build one copy. Otherwise the copy is
 * built, stored and linked to (ADR-0011).
 */
export async function handleExportUserData(
  request: ExportUserDataRequest,
  ports: DataExportPorts,
  links: ExportLinkStore,
  now: Date = new Date(),
): Promise<ExportLink> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to download your data.')
  }
  const { uid } = request.auth
  const live = await links.current(uid, now)
  if (live) return live
  const copy = await buildUserDataExport(uid, ports, now)
  return links.create(uid, JSON.stringify(copy, null, 2), now)
}

/**
 * The reads run together; one failing fails the export, so a copy is never
 * silently partial.
 */
export async function buildUserDataExport(
  uid: string,
  ports: DataExportPorts,
  now: Date,
): Promise<UserDataExport> {
  const [account, consent, sightings, organizations] = await Promise.all([
    ports.account(uid),
    ports.consent(uid),
    ports.submissions(uid),
    ports.organizations(uid),
  ])
  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    account,
    consent,
    sightings,
    organizations,
  }
}
