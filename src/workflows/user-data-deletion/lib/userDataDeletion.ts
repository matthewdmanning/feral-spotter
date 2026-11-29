/**
 * workflows/user-data-deletion/lib/userDataDeletion.ts
 * Delete My Data (#537): the server deletes every Submission the
 * account has stored or has on its way, and the account's analytics data.
 * The account stays. The device half (forgetting
 * the local history) is in the hook that calls this.
 *
 * Same protocol as account deletion (#433), so the call and its error
 * classes are its.
 */

import { DELETE_USER_DATA_URL } from '@/src/shared/config/constants'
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
 * Delete the account's Sightings and analytics data on the server. The request names no
 * account: the server reads it from the token. An ambiguous failure means
 * the Sightings may be gone. Resolves with the account's analytics epoch,
 * which names its new analytics id (shared/analytics/analyticsId.ts); 0 when
 * the server sent none.
 */
export async function deleteUserDataOnServer(uid: string): Promise<number> {
  const url = DELETE_USER_DATA_URL
  if (!url) throw new Error('DELETE_USER_DATA_URL is not set')
  const { analyticsEpoch } = await callDeletionCallable(
    url,
    uid,
    {},
    'Delete data',
  )
  return typeof analyticsEpoch === 'number' &&
    Number.isInteger(analyticsEpoch) &&
    analyticsEpoch > 0
    ? analyticsEpoch
    : 0
}
