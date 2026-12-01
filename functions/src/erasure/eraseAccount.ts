/**
 * Account erasure (#433), as one ordered, idempotent pipeline over ports.
 * The deletion guard in the app decides `deleteSightings`; this decides
 * nothing else. Every step treats "already gone" as done, so a retry after
 * a partial failure finishes the job.
 *
 * Order matters: the Auth user goes last. Until then the account still
 * exists, so a failure leaves something the user can retry from, and the
 * Storage delete's own triggers (the Submission-cap recount) still find
 * their user.
 */

import type { EmailListProvider } from '../email/EmailListProvider'
import { analyticsDistinctIds } from './analyticsDistinctId'
import type { ExportLinkStore } from '../export/exportLinks'

export interface AnalyticsEraser {
  /**
   * Delete the analytics persons identified by `distinctIds`, with their
   * events. Rejects unless the service reports every one queued.
   */
  erasePersons(distinctIds: string[]): Promise<void>
}

export interface SubmissionStore {
  /** Delete every object under the uid's Submission folder. */
  deleteUserSubmissions(uid: string): Promise<void>
  /** Account backups always go, even if the primary Sightings are retained. */
  deleteUserSubmissionBackups(uid: string): Promise<void>
  /** Delete this owner's Firestore organization records. */
  deleteUserOrganizationPermissions(uid: string): Promise<void>
  /**
   * Fence admissions before cleanup and keep outstanding reservations
   * accounted for through erasure.
   */
  retireUploadIdentity(uid: string, sightingsDeleted: boolean): Promise<void>
}

export interface AccountStore {
  /** Delete the Auth user. Resolves when the user is already gone. */
  deleteUser(uid: string): Promise<void>
}

export interface ConsentRecordStore {
  /** Shrink the account's consent records to their tombstone (ADR-0009). */
  retire(uid: string): Promise<void>
  /**
   * The account's analytics epoch (#537), read before `retire` deletes it:
   * every epoch's distinct id has to be erased.
   */
  analyticsEpoch(uid: string): Promise<number>
}

export interface ErasurePorts {
  email: EmailListProvider
  /** Stored Download My Data copies and their links (ADR-0010). */
  exports: Pick<ExportLinkStore, 'deleteAll'>
  consents: ConsentRecordStore
  analytics: AnalyticsEraser
  submissions: SubmissionStore
  accounts: AccountStore
}

export interface ErasureRequest {
  uid: string
  /** The account's one address, if it has one. */
  email?: string
  /** Chosen by the user at the deletion guard. Sightings stay otherwise. */
  deleteSightings: boolean
}

export async function eraseAccount(
  { uid, email, deleteSightings }: ErasureRequest,
  ports: ErasurePorts,
): Promise<void> {
  await ports.submissions.retireUploadIdentity(uid, deleteSightings)
  if (email) await ports.email.remove(email)
  // Every epoch's person goes; the epoch lives in the records `retire` deletes.
  const epoch = await ports.consents.analyticsEpoch(uid)
  await ports.analytics.erasePersons(analyticsDistinctIds(uid, epoch))
  await ports.submissions.deleteUserOrganizationPermissions(uid)
  // A stored copy holds the account profile, so it goes whatever is chosen.
  await ports.exports.deleteAll(uid)
  await ports.submissions.deleteUserSubmissionBackups(uid)
  if (deleteSightings) await ports.submissions.deleteUserSubmissions(uid)
  // Last before the Auth user: the records prove consent for every step above.
  await ports.consents.retire(uid)
  await ports.accounts.deleteUser(uid)
}
