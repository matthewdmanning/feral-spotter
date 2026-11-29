import { useConsentStore } from '@/src/shared/consent/useConsentStore'

/**
 * The analytics epoch (#537) names the account's PostHog distinct id.
 * Catches: a lowered epoch (an old server answer or a stale device turning
 * the account back to an id PostHog has erased); one account's epoch kept
 * for the next account on the device; a saved state from before the epoch
 * existing, or a damaged one, breaking the id.
 */

const state = () => useConsentStore.getState()

beforeEach(() => {
  state().bindChoicesTo('user-a')
})

it('restoring choices reads the epoch with the verification, and keeps the higher', () => {
  state().restoreChoices('user-a', { analyticsEpoch: 2 })
  expect(state().analyticsEpoch).toBe(2)
  expect(state().verifiedUid).toBe('user-a')

  state().restoreChoices('user-a', { analyticsEpoch: 1 })
  expect(state().analyticsEpoch).toBe(2)

  state().restoreChoices('user-a', {})
  expect(state().analyticsEpoch).toBe(2)
})

it('an epoch noted for another account changes nothing; one for this account never lowers', () => {
  state().noteAnalyticsEpoch('user-b', 5)
  expect(state().analyticsEpoch).toBe(0)

  state().noteAnalyticsEpoch('user-a', 3)
  state().noteAnalyticsEpoch('user-a', 1)
  expect(state().analyticsEpoch).toBe(3)
})

it('an account switch or sign-out clears the epoch', () => {
  state().noteAnalyticsEpoch('user-a', 3)

  state().bindChoicesTo('user-b')
  expect(state().analyticsEpoch).toBe(0)

  state().noteAnalyticsEpoch('user-b', 1)
  state().bindChoicesTo(null)
  expect(state().analyticsEpoch).toBe(0)
})

it('a saved state with no epoch, or a damaged one, reads as 0', () => {
  const migrate = useConsentStore.persist.getOptions().migrate!

  expect(migrate({ accepted: true, choicesUid: 'user-a' }, 2)).toMatchObject({
    analyticsEpoch: 0,
  })
  expect(migrate({ analyticsEpoch: '4' }, 2)).toMatchObject({
    analyticsEpoch: 0,
  })
  expect(migrate({ analyticsEpoch: 4 }, 2)).toMatchObject({ analyticsEpoch: 4 })
})
