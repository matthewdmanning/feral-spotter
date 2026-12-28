import { act, render } from '@testing-library/react-native'
import React from 'react'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import CreateSubmissionScreen from '@/src/features/draft-submission/screens/create/index'

/**
 * Regression test for the reacquire-must-not-clobber invariant (Q5 of the
 * sprint:location-mvp grilling): the Submission draft's location is only
 * ever written when the background Live-fix singleton (src/core/location/liveFix.ts)
 * reports 'resolved' — never while it's mid-reacquire ('pending') — so a
 * worse in-flight candidate can't overwrite the fix already on the draft.
 */

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}))

jest.mock('@/src/shared/lib/submissionCache', () => ({
  createSubmissionCache: jest.fn().mockResolvedValue({}),
  getCurrentCacheId: jest.fn().mockResolvedValue('cache-1'),
  updateSubmissionCache: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/src/features/draft-submission/hooks/useSubmissionSubmit', () => ({
  useSubmissionSubmit: () => ({ handleDone: jest.fn(), isSubmitting: false }),
}))

let mockCapture: {
  status: 'idle' | 'pending' | 'resolved'
  startedAt: number | null
  result: { latitude: number; longitude: number; accuracy?: number } | undefined
}

jest.mock('@/src/core/location/liveFix', () => ({
  useLocationCapture: () => mockCapture,
}))

describe('Create screen — location-commit invariant', () => {
  beforeEach(() => {
    useSubmissionStore.setState({
      cats: [],
      submission: { location_source: 'device', time_source: 'device' },
    })
  })

  it('commits on resolve, ignores a worse in-flight candidate during reacquire, and commits the reacquire result once it resolves', async () => {
    mockCapture = {
      status: 'resolved',
      startedAt: 1,
      result: { latitude: 1, longitude: 2, accuracy: 20 },
    }
    const { rerender } = await render(<CreateSubmissionScreen />)
    await act(async () => {})

    expect(useSubmissionStore.getState().submission).toMatchObject({
      latitude: 1,
      longitude: 2,
      accuracy: 20,
    })

    // Reacquire kicks off: worse in-flight candidate while still pending.
    mockCapture = {
      status: 'pending',
      startedAt: 2,
      result: { latitude: 9, longitude: 9, accuracy: 80 },
    }
    await rerender(<CreateSubmissionScreen />)
    await act(async () => {})

    expect(useSubmissionStore.getState().submission).toMatchObject({
      latitude: 1,
      longitude: 2,
      accuracy: 20,
    })

    // Reacquire resolves — now it commits, even though the new fix is worse
    // than the original (Q5: replace once resolved, not "only if better").
    mockCapture = {
      status: 'resolved',
      startedAt: 2,
      result: { latitude: 9, longitude: 9, accuracy: 80 },
    }
    await rerender(<CreateSubmissionScreen />)
    await act(async () => {})

    expect(useSubmissionStore.getState().submission).toMatchObject({
      latitude: 9,
      longitude: 9,
      accuracy: 80,
    })
  })

  // An early Submit used to send no coordinates at all.
  it('commits a coarse first reading while the draft has no location', async () => {
    mockCapture = {
      status: 'pending',
      startedAt: 1,
      result: { latitude: 3, longitude: 4, accuracy: 120 },
    }
    await render(<CreateSubmissionScreen />)
    await act(async () => {})

    expect(useSubmissionStore.getState().submission).toMatchObject({
      latitude: 3,
      longitude: 4,
      accuracy: 120,
    })
  })

  it('never writes a manually-pinned location, even once the background fix resolves', async () => {
    useSubmissionStore.setState({
      cats: [],
      submission: {
        location_source: 'pin',
        time_source: 'device',
        latitude: 5,
        longitude: 6,
      },
    })
    mockCapture = {
      status: 'resolved',
      startedAt: 1,
      result: { latitude: 1, longitude: 2, accuracy: 20 },
    }
    await render(<CreateSubmissionScreen />)
    await act(async () => {})

    expect(useSubmissionStore.getState().submission).toMatchObject({
      latitude: 5,
      longitude: 6,
    })
  })
})
