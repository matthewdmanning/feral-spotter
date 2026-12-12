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
import type { CallableRequest } from '../callable'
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
  /** Plain-language notes for the person reading the file, first. */
  readme: string[]
  formatVersion: number
  exportedAt: string
  account: ExportedAccount
  consent: { current: ConsentSnapshot; history: ConsentEvent[] }
  sightings: ExportedSubmission[]
  organizations: ExportedOrganizations
}

/** The data is ignored: the token names the account. */
export type ExportUserDataRequest = CallableRequest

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
 * What the downloaded file says about itself. The retrieval time comes
 * first: the copy shows the data as it was then, and a later download in
 * the same day hands out this same copy (ADR-0011).
 */
export function exportReadme(retrievedAt: Date): string[] {
  return [
    `Feral Spotter data download, retrieved ${retrievedAt.toISOString()} (UTC).`,
    'This file shows what Feral Spotter held about your account at that time. Changes made after it are not in it.',
    'account: your sign-in profile.',
    'consent: your current consent choices and the history of each change.',
    'sightings: the stored details of each Sighting. Photos are listed by file name, type and size; the images are not included. A Sighting whose details could not be read shows "metadata": null.',
    'organizations: your memberships, sharing permissions, comments and reactions.',
  ]
}

/**
 * The reads run together; one failing fails the export. A single Sighting
 * whose stored details cannot be parsed is kept, with `metadata: null`, and
 * the readme says so.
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
    readme: exportReadme(now),
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    account,
    consent,
    sightings,
    organizations,
  }
}
