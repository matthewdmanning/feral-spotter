/**
 * shared/analytics/analyticsId.ts
 * The PostHog distinct id of an account (#537).
 *
 * PostHog never accepts a deleted distinct id again: later events for it do
 * not create a new person. So Delete My Data gives the account a new
 * analytics id, by raising its analytics epoch. Epoch 0 is the Firebase uid
 * itself; epoch n above 0 is `${uid}~${n}`. The server builds the same
 * format (functions/), so the two must not drift.
 */

import {
  analyticsEpochFor,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'

/** The distinct id for `uid` at `epoch`; an unknown or invalid epoch is 0. */
export function analyticsDistinctId(uid: string, epoch: number): string {
  return Number.isInteger(epoch) && epoch > 0 ? `${uid}~${epoch}` : uid
}

/**
 * The distinct id this device uses for `uid` now: the stored epoch of the
 * account the consent store is scoped to. Another account's epoch is never
 * used (analyticsEpochFor).
 */
export function currentAnalyticsId(uid: string): string {
  return analyticsDistinctId(
    uid,
    analyticsEpochFor(useConsentStore.getState(), uid),
  )
}
