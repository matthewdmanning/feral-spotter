import { act, render, waitFor } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { SubmittedQueueRuntime } from '@/src/features/draft-submission/components/SubmittedQueueRuntime'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import {
  hydrateSubmittedQueue,
  useSubmittedQueueStore,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import { uploadSubmissionMetadata } from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import * as cache from '@/src/shared/lib/submissionCache'
import { queuedSubmission } from '@/src/test-utils/queueFixtures'

jest.mock('@/src/features/draft-submission/lib/analytics', () => ({
  fireAnalyticsEvent: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionPhoto: jest.fn(),
  uploadSubmissionMetadata: jest.fn(),
  finalizeSubmissionPhotoMetadata: jest.fn(async () => {}),
  deleteSubmissionPhoto: jest.fn(async () => {}),
}))

// A failed entry leaves a retry timer of up to 15 minutes, which would keep
// Jest running. A pass over an empty queue clears it.
afterEach(async () => {
  await act(async () => {
    useSubmittedQueueStore.setState({ entries: [] })
    await processSubmittedQueue()
  })
})

// Failure caught: a waiting Sighting that only retries after a restart.
it('retries when the connection returns and when the app is reopened', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  let appState: (state: AppStateStatus) => void = () => {}
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      appState = listener
      return { remove: jest.fn() } as unknown as ReturnType<
        typeof AppState.addEventListener
      >
    })
  jest.mocked(uploadSubmissionMetadata).mockRejectedValue(new Error('offline'))
  useAuthStore.setState({ user: { uid: 'u1', email: null }, isReady: true })
  useDraftStartupStore.setState({ phase: 'ready' })
  useUIStore.setState({ isOnline: false })
  await hydrateSubmittedQueue()
  await cache.createSubmissionCache('row', {
    location_method: 'device',
    time_method: 'device',
  })
  await cache.transitionSubmission('row', 'Sending')
  useSubmittedQueueStore.getState().add(queuedSubmission())
  const attempts = () => useSubmittedQueueStore.getState().entries[0].attempts

  await render(<SubmittedQueueRuntime />)
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()

  await act(async () => useUIStore.setState({ isOnline: true }))
  await waitFor(() => expect(attempts()).toBe(1))

  await act(async () => appState('active'))
  await waitFor(() => expect(attempts()).toBe(2))
})
