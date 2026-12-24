import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { act, renderHook, waitFor } from '@testing-library/react-native'

import * as cache from '@/src/shared/lib/submissionCache'
import {
  uploadSubmissionMetadata,
  uploadSubmissionPhoto,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { isDraftBusy } from '@/src/features/draft-submission/lib/draft'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import { discardDraftAndGoHome } from '@/src/features/draft-submission/hooks/confirmResetSubmission'
import { useSubmissionSubmit } from '@/src/features/draft-submission/hooks/useSubmissionSubmit'
import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import type { PhotoUploadResponse } from '@/src/shared/types'

/**
 * Finished saves the Sighting to the upload queue (#590). While it saves, the
 * draft must not change under it: a Reset there would empty the photo pool,
 * and a second tap would queue the Sighting twice. A photo whose upload had
 * already failed must be queued again, or the Sighting never sends.
 */
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
  },
}))
jest.mock('@/src/core/location/liveFix', () => ({
  stopLocationCapture: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/analytics', () => ({
  fireAnalyticsEvent: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionMetadata: jest.fn(),
  finalizeSubmissionPhotoMetadata: jest.fn().mockResolvedValue(undefined),
  uploadSubmissionPhoto: jest.fn(),
  deleteSubmissionUploads: jest.fn().mockResolvedValue(undefined),
}))
jest.mock('@/src/features/auth/lib', () => ({
  authProvider: {
    getCurrentUser: () => ({ uid: 'uid-owner' }),
    onAuthStateChanged: () => () => {},
  },
}))

const pendingPhoto = submissionPhoto({ uri: 'file://photo-1.jpg' })

const landed = {
  cloud_storage_path: 'submissions/uid-owner/sub-1/photo-1.jpg',
  cloud_storage_url: 'https://cdn.example/photo-1.jpg',
}

function confirmSubmit(): Promise<void> | void {
  const confirm = useUIStore
    .getState()
    .dialog?.buttons.find((b) => b.text === 'Submit')
  useUIStore.setState({ dialog: null })
  return confirm!.onPress!() as Promise<void> | void
}

let land: (result: PhotoUploadResponse) => void

beforeEach(async () => {
  useAuthStore.setState({ user: { uid: 'uid-owner' } as never, isReady: true })
  jest.clearAllMocks()
  // The upload never finishes on its own; each test decides when it lands.
  jest.mocked(uploadSubmissionPhoto).mockImplementation(
    () =>
      new Promise((resolve) => {
        land = resolve
      }),
  )
  jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)
  useUIStore.setState({ dialog: null })
  useSubmissionStore.getState().clearDraft()
  usePhotoStore.setState({ photos: [], source: null, submissionId: 'sub-1' })
  usePhotoStore.getState().addPhoto(pendingPhoto)
  useSubmissionStore.getState().addCat(observedCat())
  await cache.createSubmissionCache('cache-1', {
    location_method: 'device',
    time_method: 'device',
  })
})

it('locks the draft while it saves, then queues the stuck upload and sends once', async () => {
  const { result } = await renderHook(() => useSubmissionSubmit())
  await act(() => result.current.handleDone())
  await act(async () => {
    const saving = confirmSubmit()
    // Mid-save: a second Submit Sighting opens nothing, and Reset clears
    // nothing.
    expect(isDraftBusy()).toBe(true)
    result.current.handleDone()
    expect(useUIStore.getState().dialog).toBeNull()
    await discardDraftAndGoHome()
    expect(usePhotoStore.getState().photos).toHaveLength(1)
    await saving
  })
  expect(result.current.isSubmitting).toBe(false)
  expect(useSubmittedQueueStore.getState().entries).toHaveLength(1)

  // The photo had no upload running; the queue started one.
  await waitFor(() => expect(uploadSubmissionPhoto).toHaveBeenCalledTimes(1))
  await act(async () => {
    land(landed)
    await processSubmittedQueue()
  })
  expect(uploadSubmissionMetadata).toHaveBeenCalledTimes(1)
  expect(jest.mocked(uploadSubmissionMetadata).mock.calls[0][0]).toEqual(
    expect.objectContaining({ photo_paths: [landed.cloud_storage_path] }),
  )
  expect((await cache.getSubmissionCache('cache-1'))?.status).toBe('Submitted')
})

it('does not queue when the draft is cleared while it saves', async () => {
  const { result } = await renderHook(() => useSubmissionSubmit())
  await act(() => result.current.handleDone())
  await act(async () => {
    const saving = confirmSubmit()
    // Torn down by a path that does not go through the lock.
    usePhotoStore.getState().clearPhotos(true)
    await saving
  })
  expect(useSubmittedQueueStore.getState().entries).toEqual([])
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
  expect((await cache.getSubmissionCache('cache-1'))?.status).toBe(
    'In Progress',
  )
  expect(isDraftBusy()).toBe(false)
})

it('keeps a rejected send in the queue and marks the row Failed', async () => {
  usePhotoStore.getState().updatePhoto('photo-1', { uploaded: true, ...landed })
  jest.mocked(uploadSubmissionMetadata).mockRejectedValue(new Error('down'))
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { result } = await renderHook(() => useSubmissionSubmit())
  await act(() => result.current.handleDone())
  await act(async () => {
    await confirmSubmit()
    await processSubmittedQueue()
  })
  expect((await cache.getSubmissionCache('cache-1'))?.status).toBe('Failed')
  expect(useSubmittedQueueStore.getState().entries[0]).toEqual(
    expect.objectContaining({ status: 'failed' }),
  )
  // Finished already left the draft; the failure raises no popup.
  expect(useUIStore.getState().dialog).toBeNull()
})
