import { render, screen } from '@testing-library/react-native'
import React from 'react'
import CreateSubmissionScreen from '@/src/features/draft-submission/screens/create/index'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionCopy } from '@/src/shared/config/text'
import { formatDateTime } from '@/src/shared/utils/formatDateTime'

// LOGIC-1: a manual-time draft with no time chosen used to show today's date
// in the picker, so an unset time read as set and was submitted as "now".

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}))

jest.mock('@/src/shared/lib/submissionCache', () => ({
  createSubmissionCache: jest.fn().mockResolvedValue({}),
  getCurrentCacheId: jest.fn().mockResolvedValue('cache-1'),
}))

jest.mock('@/src/features/draft-submission/hooks/useSubmissionSubmit', () => ({
  useSubmissionSubmit: () => ({
    handleDone: jest.fn(),
  }),
}))

jest.mock('@/src/core/location/liveFix', () => ({
  useLocationCapture: () => ({
    status: 'idle',
    startedAt: null,
    result: undefined,
  }),
}))

describe('Submission Details manual time', () => {
  // Only Reset could fix a wrong time: the row turned into plain text.
  it('keeps a chosen time editable', async () => {
    const chosen = new Date('2026-01-02T03:04:00Z')
    useSubmissionStore.setState({
      cats: [observedCat()],
      submission: {
        location_source: 'pin',
        time_source: 'manual',
        manual_time: chosen.toISOString(),
      },
    })

    await render(<CreateSubmissionScreen />)

    expect(
      screen.getByRole('button', { name: formatDateTime(chosen) }),
    ).toBeTruthy()
  })

  it('reads "Time unknown" until the user picks a time', async () => {
    useSubmissionStore.setState({
      cats: [observedCat()],
      submission: { location_source: 'pin', time_source: 'manual' },
    })

    await render(<CreateSubmissionScreen />)

    expect(screen.getByText(submissionCopy.time.unknown)).toBeTruthy()
  })
})
