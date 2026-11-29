/**
 * workflows/sighting-deletion/lib/sightingDeletion.ts
 * Delete My Sightings (#537): the server deletes every Submission the
 * account has stored, and the account stays. The device half (forgetting
 * the local history) is in the hook that calls this.
 *
 * Same protocol as account deletion (#433), so the call and its error
 * classes are its.
 */

import { DELETE_SIGHTINGS_URL } from '@/src/shared/config/constants'
import {
  AmbiguousDeletionError,
  DeletionRefusedError,
  RecentSignInRequiredError,
  callDeletionCallable,
} from '@/src/workflows/account-deletion/lib/accountDeletion'

export {
  AmbiguousDeletionError,
  DeletionRefusedError,
  RecentSignInRequiredError,
}

/**
 * Delete the account's Sightings on the server. The request names no
 * account: the server reads it from the token. An ambiguous failure means
 * the Sightings may be gone.
 */
export async function deleteSightingsOnServer(uid: string): Promise<void> {
  const url = DELETE_SIGHTINGS_URL
  if (!url) throw new Error('DELETE_SIGHTINGS_URL is not set')
  await callDeletionCallable(url, uid, {}, 'Delete Sightings')
}
