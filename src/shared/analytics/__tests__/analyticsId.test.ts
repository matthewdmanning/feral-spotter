import {
  analyticsDistinctId,
  currentAnalyticsId,
} from '@/src/shared/analytics/analyticsId'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

/**
 * Catches: a format drift from the server's. The server (functions/) builds
 * the same ids; if the two disagree, the app identifies as a person the
 * erasure never touched, or as one PostHog already refuses. Also catches
 * one account's epoch naming another account's id.
 */

describe('analyticsDistinctId', () => {
  it.each([
    ['uid-a', 0, 'uid-a'],
    ['uid-a', 1, 'uid-a~1'],
    ['uid-a', 12, 'uid-a~12'],
  ])('%s at epoch %i is %s', (uid, epoch, id) => {
    expect(analyticsDistinctId(uid, epoch)).toBe(id)
  })

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'an invalid epoch (%s) reads as 0',
    (epoch) => {
      expect(analyticsDistinctId('uid-a', epoch)).toBe('uid-a')
    },
  )
})

describe('currentAnalyticsId', () => {
  it('uses the stored epoch of the account the store is scoped to, and no other', () => {
    useConsentStore.setState({ choicesUid: 'uid-a', analyticsEpoch: 2 })

    expect(currentAnalyticsId('uid-a')).toBe('uid-a~2')
    expect(currentAnalyticsId('uid-b')).toBe('uid-b')
  })
})
