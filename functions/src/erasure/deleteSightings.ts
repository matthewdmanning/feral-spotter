/**
 * The callable behind Settings → Delete My Sightings (#537): delete every
 * Submission the caller has stored, and keep the account. The caller is the
 * account whose Sightings go: the uid comes from the verified token, never
 * from the request. The request carries no fields, so there is nothing in
 * it to trust.
 */

import { HttpsError } from 'firebase-functions/v2/https'
import {
  RECENT_SIGN_IN_SECONDS,
  type DeleteAccountRequest,
} from './deleteAccount'

/**
 * Only the two Storage deletes. The account, its consent records, email
 * subscription, analytics person and organization records stay, so those
 * ports are not reachable from here.
 */
export interface SightingDeletionPorts {
  /** Delete every object under the uid's Submission folder. */
  deleteUserSubmissions(uid: string): Promise<void>
  /**
   * Delete the backups of Submissions created before `before`. Later
   * Submissions are still backed up: the account carries on.
   */
  purgeUserSubmissionBackups(uid: string, before: Date): Promise<void>
}

/**
 * Same request shape as `deleteAccount`: the verified token, plus data this
 * callable ignores.
 */
export type DeleteSightingsRequest = DeleteAccountRequest

/**
 * Backups go first: if the Submission delete then fails, the retry still
 * finds the Submissions it must delete, and no backup outlives them.
 *
 * The upload ledger needs no step here. It counts Submissions for life
 * (deleting refunds nothing), measures bytes from live Storage objects, and
 * the Submission-cap recount trigger clears `submissionCapReached` as the
 * metadata.json objects go. So the account can submit again afterwards.
 */
export async function handleDeleteSightings(
  request: DeleteSightingsRequest,
  ports: SightingDeletionPorts,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<{ deleted: true }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to delete Sightings.')
  }
  const authTime = request.auth.token.auth_time ?? 0
  if (nowSeconds - authTime > RECENT_SIGN_IN_SECONDS) {
    throw new HttpsError('failed-precondition', 'requires-recent-login')
  }
  const { uid } = request.auth
  // Rounded up: an object from the request's own second counts as earlier.
  await ports.purgeUserSubmissionBackups(uid, new Date((nowSeconds + 1) * 1000))
  await ports.deleteUserSubmissions(uid)
  return { deleted: true }
}
