import { act, waitFor } from '@testing-library/react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  hydrateSubmittedQueue,
  useSubmittedQueueStore,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import {
  holdSubmittedQueue,
  processSubmittedQueue,
  purgeSubmittedQueueOf,
} from '@/src/features/draft-submission/lib/submittedQueue'
import {
  finalizeSubmissionPhotoMetadata,
  uploadSubmissionMetadata,
  uploadSubmissionPhoto,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { UploadAdmissionError } from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import * as cache from '@/src/shared/lib/submissionCache'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

jest.mock('@/src/features/draft-submission/lib/analytics', () => ({
  fireAnalyticsEvent: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionPhoto: jest.fn(),
  uploadSubmissionMetadata: jest.fn(async () => {}),
  finalizeSubmissionPhotoMetadata: jest.fn(async () => {}),
  deleteSubmissionPhoto: jest.fn(async () => {}),
}))

const landed = {
  cloud_storage_path: 'submissions/owner/sub/photo-0.jpg',
  cloud_storage_url: 'https://cdn.example/photo-0.jpg',
}

beforeEach(async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  useAuthStore.setState({ user: { uid: 'owner' } as never, isReady: true })
  jest.mocked(uploadSubmissionPhoto).mockResolvedValue(landed)
  await hydrateSubmittedQueue()
  await cache.createSubmissionCache('row', {
    location_method: 'device',
    time_method: 'device',
  })
  await cache.transitionSubmission('row', 'Sending')
  // Uploaded before Finished, and waiting long enough to be swept.
  useSubmittedQueueStore.getState().add({
    id: 'sub',
    uid: 'owner',
    cacheId: 'row',
    submission: { location_type: 'device', time_type: 'device' },
    cats: [observedCat()],
    boxes: {},
    photos: [submissionPhoto({ uploaded: true, ...landed })],
    sharing: null,
    declines: null,
    status: 'waiting',
    attempts: 0,
  })
})

const entries = () => useSubmittedQueueStore.getState().entries

// Failure caught: metadata.json listing a photo the server's sweep removed.
it('uploads a swept photo again before sending metadata', async () => {
  jest
    .mocked(finalizeSubmissionPhotoMetadata)
    .mockRejectedValueOnce({ code: 'storage/object-not-found' })
  await act(() => processSubmittedQueue())
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
  expect(entries()[0].photos[0].uploaded).toBe(false)

  await act(() => processSubmittedQueue({ retryNow: true }))
  expect(uploadSubmissionPhoto).toHaveBeenCalledTimes(1)
  expect(uploadSubmissionMetadata).toHaveBeenCalledTimes(1)
  expect(entries()).toEqual([])
})

// Failure caught: a deleted Sighting retried for ever, or brought back.
it('drops an entry whose data the user deleted on the server', async () => {
  jest
    .mocked(uploadSubmissionMetadata)
    .mockRejectedValueOnce(new UploadAdmissionError(403, 'submission_deleted'))
  await act(() => processSubmittedQueue())
  expect(entries()).toEqual([])
  expect(await cache.getSubmissionCache('row')).toBeNull()
})

// Failure caught: a Sighting sent while Delete My Data erases the account.
it('sends nothing while held, and a purge leaves nothing to send', async () => {
  const resume = holdSubmittedQueue('owner')
  await act(() => processSubmittedQueue({ retryNow: true }))
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()

  await act(() => purgeSubmittedQueueOf('owner'))
  await act(async () => resume())
  await waitFor(() => expect(entries()).toEqual([]))
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
})
