/**
 * The callable behind Settings → Delete My Data (#537): delete every
 * Submission the caller has stored or has in flight, their backups and
 * their analytics persons, and keep the account. The caller is the account
 * whose data goes: the uid comes from the verified token, never from the
 * request. The request carries no fields, so there is nothing in it to
 * trust.
 */

import { HttpsError } from 'firebase-functions/v2/https'
import {
  RECENT_SIGN_IN_SECONDS,
  type DeleteAccountRequest,
} from './deleteAccount'
import { analyticsDistinctIds } from './analyticsDistinctId'
import type { AnalyticsEraser } from './eraseAccount'
import type { ExportLinkStore } from '../export/exportLinks'

/**
 * The account, its consent records, email subscription and organization
 * records stay, so those ports are not reachable from here.
 */
export interface UserDataDeletionPorts {
  /**
   * Record every Submission ID the account has admitted or stored, so a
   * grant, a late object or a late backup for it is refused or deleted
   * from now on. Returns the IDs. Idempotent: a retry adds to the record.
   */
  fenceSubmissions(uid: string): Promise<string[]>
  /**
   * Fence the backups of these Submissions, then delete the backups. A
   * Submission with any other ID is still backed up: the account carries on.
   */
  purgeUserSubmissionBackups(
    uid: string,
    submissionIds: string[],
  ): Promise<void>
  /** Delete the objects of these Submissions only; other IDs stay. */
  deleteUserSubmissions(uid: string, submissionIds: string[]): Promise<void>
  /** Stored Download My Data copies and their links (ADR-0011). */
  exports: Pick<ExportLinkStore, 'deleteAll'>
  /** Delete the analytics persons, with their events. */
  analytics: AnalyticsEraser
  /** The account's analytics epoch (0 when it never advanced). */
  analyticsEpoch(uid: string): Promise<number>
  /**
   * Move the account to a new analytics id after its old ones were erased
   * (a deleted distinct id must not be reused). Resolves the new epoch:
   * at least `from + 1`.
   */
  advanceAnalyticsEpoch(uid: string, from: number): Promise<number>
}

/**
 * Same request shape as `deleteAccount`: the verified token, plus data this
 * callable ignores.
 */
export type DeleteUserDataRequest = DeleteAccountRequest

/**
 * Delete means delete: data is removed as soon as it reaches the server.
 * The order makes that hold and makes a retry safe:
 *
 * 1. Fence first. Every Submission ID admitted before this request is
 *    recorded, so anything that lands after a later step (a late photo or
 *    metadata.json from a grant still open, a late backup event) is
 *    deleted or dropped instead of surviving. A Submission admitted after
 *    the request is not in the fence and is kept.
 * 2. Backups next, passing the fenced IDs: the backup fence is written
 *    before the backups go. If the Submission delete then fails, the retry
 *    still finds the Submissions it must delete, and no backup outlives
 *    them.
 * 3. Submissions, only the fenced ones. A Submission admitted after the
 *    fence (another device) is outside the request and must survive, so
 *    neither sweep touches the whole uid folder.
 * 4. Download My Data copies, after the Submissions: they hold the
 *    Sightings just deleted. If this fails, the Submissions are already
 *    gone and the retry deletes the copies.
 * 5. Analytics last. It is a call to an outside service, the step most
 *    likely to fail for reasons of its own; the Storage data is already
 *    gone by then. The epoch advances first, then the distinct id of every
 *    earlier epoch is erased (PostHog says never to reuse a deleted id).
 *    So the account never goes on under an id that may already be erased:
 *    if the erase fails, the app reads the new epoch and the old ids wait
 *    for a retry. A retry is a new request: it advances again and erases
 *    every id up to the one before, so nothing older survives.
 *
 * The upload ledger needs no step here. It counts Submissions for life
 * (deleting refunds nothing), measures bytes from live Storage objects, and
 * the Submission-cap recount trigger clears `submissionCapReached` as the
 * metadata.json objects go. So the account can submit again afterwards.
 */
export async function handleDeleteUserData(
  request: DeleteUserDataRequest,
  ports: UserDataDeletionPorts,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<{ deleted: true; analyticsEpoch: number }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to delete your data.')
  }
  const authTime = request.auth.token.auth_time ?? 0
  if (nowSeconds - authTime > RECENT_SIGN_IN_SECONDS) {
    throw new HttpsError('failed-precondition', 'requires-recent-login')
  }
  const { uid } = request.auth
  const submissionIds = await ports.fenceSubmissions(uid)
  await ports.purgeUserSubmissionBackups(uid, submissionIds)
  await ports.deleteUserSubmissions(uid, submissionIds)
  // Stored Download My Data copies hold the Sightings just deleted.
  await ports.exports.deleteAll(uid)
  const epoch = await ports.analyticsEpoch(uid)
  const analyticsEpoch = await ports.advanceAnalyticsEpoch(uid, epoch)
  await ports.analytics.erasePersons(analyticsDistinctIds(uid, epoch))
  return { deleted: true, analyticsEpoch }
}
