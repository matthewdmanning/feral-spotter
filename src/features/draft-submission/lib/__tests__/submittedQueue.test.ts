import { act, waitFor } from '@testing-library/react-native'
import { File, Paths } from 'expo-file-system'
import { MAX_QUEUED_UPLOAD_GRANTS } from '@/src/shared/config/constants'
import { MAX_PHOTO_BYTES } from '@/src/shared/config/submissionLimits'
import { submissionCopy } from '@/src/shared/config/text'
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
import * as admission from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import * as cache from '@/src/shared/lib/submissionCache'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import { queuedSubmission } from '@/src/test-utils/queueFixtures'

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
  useAuthStore.setState({
    user: { uid: 'owner', email: null },
    isReady: true,
  })
  jest.mocked(uploadSubmissionPhoto).mockResolvedValue(landed)
  await hydrateSubmittedQueue()
  await cache.createSubmissionCache('row', {
    location_method: 'device',
    time_method: 'device',
  })
  await cache.transitionSubmission('row', 'Sending')
  // Uploaded before Finished, and waiting long enough to be swept.
  useSubmittedQueueStore.getState().add(
    queuedSubmission({
      uid: 'owner',
      cats: [observedCat()],
      photos: [submissionPhoto({ uploaded: true, ...landed })],
    }),
  )
})

// A failed entry leaves a retry timer of up to 15 minutes, which would keep
// Jest running. A pass over an empty queue clears it.
afterEach(async () => {
  await act(async () => {
    useSubmittedQueueStore.setState({ entries: [] })
    await processSubmittedQueue()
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
    .mockRejectedValueOnce(
      new admission.UploadAdmissionError(403, 'submission_deleted'),
    )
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

// Failure caught: a failing send hammering the server, or waiting for ever.
it('doubles the retry delay up to its limit', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(1_000_000)
  jest.mocked(uploadSubmissionMetadata).mockRejectedValue(new Error('offline'))
  const delays: number[] = []
  for (let i = 0; i < 7; i += 1) {
    await act(() => processSubmittedQueue({ retryNow: true }))
    delays.push(entries()[0].nextAttemptAt! - 1_000_000)
  }
  expect(delays.map((ms) => ms / 1000)).toEqual([
    30, 60, 120, 240, 480, 900, 900,
  ])
  jest.mocked(uploadSubmissionMetadata).mockResolvedValue()
})

// Failure caught: failing entries holding all of the server's open grants,
// so that the current draft's photos are refused.
it('starts no new entry while the queue’s share of grants is held by failed ones', async () => {
  const granted = new Set<string>()
  jest
    .spyOn(admission, 'hasOpenUploadGrant')
    .mockImplementation((id) => granted.has(id))
  const attempted: string[] = []
  let online = false
  jest
    .mocked(uploadSubmissionPhoto)
    .mockImplementation(async (_photo, _uid, id) => {
      attempted.push(id)
      granted.add(id)
      if (!online) throw new Error('storage/retry-limit-exceeded')
      return landed
    })
  const ids = Array.from(
    { length: MAX_QUEUED_UPLOAD_GRANTS + 2 },
    (_, i) => `s${i}`,
  )
  useSubmittedQueueStore.setState({
    entries: ids.map((id) =>
      queuedSubmission({
        id,
        uid: 'owner',
        cacheId: `row-${id}`,
        photos: [submissionPhoto({ local_id: `photo-${id}` })],
      }),
    ),
  })

  await act(() => processSubmittedQueue())
  expect(attempted).toEqual(ids.slice(0, MAX_QUEUED_UPLOAD_GRANTS))

  // The waiting ones are not failed, and go out once the first ones have.
  expect(entries().map((e) => e.status)).toEqual([
    ...Array(MAX_QUEUED_UPLOAD_GRANTS).fill('failed'),
    'waiting',
    'waiting',
  ])
  online = true
  await act(() => processSubmittedQueue({ retryNow: true }))
  expect(attempted.slice(MAX_QUEUED_UPLOAD_GRANTS)).toEqual(ids)
  expect(entries()).toEqual([])
})

// Failure caught: a Sighting that can never upload, shown as "Upload will
// retry" with no word of why.
it.each([
  ['photo_file_missing', null],
  ['photo_too_large', MAX_PHOTO_BYTES],
  [undefined, MAX_PHOTO_BYTES - 1],
])('gives the reason %s for a failed photo of %s bytes', async (why, bytes) => {
  const file = new File(Paths.document, `photo-${bytes}.jpg`)
  if (bytes !== null) {
    file.create({ intermediates: true, overwrite: true })
    file.write(new Uint8Array(bytes))
  }
  jest
    .mocked(uploadSubmissionPhoto)
    .mockRejectedValue(new Error('storage/unknown'))
  useSubmittedQueueStore.setState({
    entries: [
      queuedSubmission({
        uid: 'owner',
        photos: [submissionPhoto({ uri: file.uri })],
      }),
    ],
  })

  await act(() => processSubmittedQueue())

  expect(entries()[0].status).toBe('failed')
  expect(entries()[0].refusal).toBe(why)
  if (why) expect(submissionCopy.alerts.uploadRefused[why]).toBeTruthy()
})

// Failure caught: dropping the refusal reason when the JPEG uploaded but its
// RAW/DNG sidecar did not.
it('keeps the refusal reason when the main photo uploaded but its RAW failed', async () => {
  const rawFile = new File(Paths.document, 'photo-raw.dng')
  useSubmittedQueueStore.setState({
    entries: [
      queuedSubmission({
        uid: 'owner',
        photos: [
          submissionPhoto({
            uploaded: true,
            ...landed,
            raw_uri: rawFile.uri,
            raw_cloud_storage_path: undefined,
            upload_refusal: 'photo_file_missing',
          }),
        ],
      }),
    ],
  })
  jest
    .mocked(uploadSubmissionPhoto)
    .mockRejectedValue(new Error('storage/unknown'))

  await act(() => processSubmittedQueue())

  expect(entries()[0].status).toBe('failed')
  expect(entries()[0].refusal).toBe('photo_file_missing')
})
