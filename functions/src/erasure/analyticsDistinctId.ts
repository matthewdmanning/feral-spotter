/**
 * The analytics distinct id of an account (#537). PostHog deletion is
 * asynchronous and a deleted distinct id must not be reused, so each time
 * an account's data is deleted its analytics epoch advances and the app
 * identifies under a new id. Epoch 0 is the Firebase uid itself; epoch n
 * above 0 is `${uid}~${n}`. The app implements the same format.
 */

/** Separates the uid from the epoch. Firebase uids never contain it. */
const EPOCH_SEPARATOR = '~'

/** The distinct id the account's analytics events carry in this epoch. */
export function analyticsDistinctId(uid: string, epoch: number): string {
  return epoch > 0 ? `${uid}${EPOCH_SEPARATOR}${epoch}` : uid
}

/** Every distinct id the account has used, epochs 0 through `epoch`. */
export function analyticsDistinctIds(uid: string, epoch: number): string[] {
  return Array.from({ length: Math.max(epoch, 0) + 1 }, (_, n) =>
    analyticsDistinctId(uid, n),
  )
}
