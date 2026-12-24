import AsyncStorage from '@react-native-async-storage/async-storage'
import { File, Paths } from 'expo-file-system'
import {
  hydrateSubmittedQueue,
  persistSubmittedQueue,
  useSubmittedQueueStore,
  type QueuedSubmission,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import { uploadSubmissionMetadata } from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import {
  createSubmissionCache,
  getAllSubmissionCaches,
  getCurrentCacheId,
  getSubmissionCache,
  updateSubmissionCache,
} from '@/src/shared/lib/submissionCache'
import { queuedSubmission } from '@/src/test-utils/queueFixtures'
import { wipeDeviceData } from '@/src/workflows/account-deletion/lib/accountDeletion'

jest.mock('@/src/features/auth/lib', () => ({
  authProvider: {
    getCurrentUser: () => null,
    onAuthStateChanged: () => () => {},
  },
}))
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionMetadata: jest.fn(async () => {}),
  deleteSubmissionUploads: jest.fn(async () => {}),
}))
jest.mock('@/src/core/location/liveFix', () => ({
  stopLocationCapture: jest.fn(),
}))

const file = (id: string) =>
  new File(Paths.document, `submission-queue/${id}/photo.jpg`)

function queued(id: string, uid: string): QueuedSubmission {
  file(id).create({ intermediates: true, overwrite: true })
  return queuedSubmission({ id, uid, cacheId: `row-${id}` })
}

async function historyRow(id: string, uid: string) {
  await createSubmissionCache(id, {
    location_method: 'device',
    time_method: 'device',
  })
  await updateSubmissionCache(id, { user_id: uid })
}

const rowIds = async () =>
  (await getAllSubmissionCaches()).map((row) => row.id).sort()

// Failure caught: the deleted account's history left on the device because the
// queue could not be read. Runs first: the queue is read only once.
it('drops the erased account rows when the queue cannot be read', async () => {
  // The last row created is the current draft's, which the wipe discards.
  await historyRow('row-kept', 'other')
  await historyRow('row-gone', 'erased')
  const getItem = jest.mocked(AsyncStorage.getItem)
  const read = getItem.getMockImplementation()!
  getItem.mockImplementation((key, callback) =>
    key === 'submitted-queue'
      ? Promise.reject(new Error('unreadable'))
      : read(key, callback),
  )
  jest.spyOn(console, 'warn').mockImplementation(() => {})

  expect(await wipeDeviceData('erased')).toBe(false)
  getItem.mockImplementation(read)

  expect(await rowIds()).toEqual(['row-kept'])
  expect(await AsyncStorage.getItem('submission_cache_row-gone')).toBeNull()
})

// Failure caught: another account's queued Sighting losing its history row, so
// it never shows on the Sightings screen.
it('keeps only the history rows that queued Sightings point to', async () => {
  await hydrateSubmittedQueue()
  useSubmittedQueueStore.getState().add(queued('gone', 'erased'))
  useSubmittedQueueStore.getState().add(queued('kept', 'other'))
  await persistSubmittedQueue()
  await historyRow('row-gone', 'erased')
  await historyRow('row-kept', 'other')
  await historyRow('row-sent', 'other')
  await historyRow('row-old', 'erased')

  expect(await wipeDeviceData('erased')).toBe(true)

  expect(await rowIds()).toEqual(['row-kept'])
  const keys = await AsyncStorage.getAllKeys()
  expect(
    keys.filter((key) => key.startsWith('submission_cache')).sort(),
  ).toEqual(['submission_cache_index', 'submission_cache_row-kept'])
  expect(await getCurrentCacheId()).toBeNull()
})

// Failure caught: a kept row that is never marked as sent, because the wipe
// broke its link to the queued Sighting.
it('sends the kept Sighting for its owner and marks its row Submitted', async () => {
  await hydrateSubmittedQueue()
  useSubmittedQueueStore.getState().add(queued('kept', 'other'))
  await persistSubmittedQueue()
  await historyRow('row-kept', 'other')
  // The next draft's row is the one the wipe discards.
  await historyRow('row-draft', 'erased')
  expect(await wipeDeviceData('erased')).toBe(true)
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()

  useAuthStore.setState({ user: { uid: 'other', email: null }, isReady: true })
  await processSubmittedQueue({ retryNow: true })

  expect(uploadSubmissionMetadata).toHaveBeenCalledTimes(1)
  expect((await getSubmissionCache('row-kept'))?.status).toBe('Submitted')
  expect(useSubmittedQueueStore.getState().entries).toEqual([])
})

// Failures caught: an erased account's unsent photos left on the device, or
// another account's unsent Sighting wiped with them.
it('removes the erased account queue and files and keeps another account', async () => {
  await hydrateSubmittedQueue()
  useSubmittedQueueStore.getState().add(queued('gone', 'erased'))
  useSubmittedQueueStore.getState().add(queued('kept', 'other'))
  await persistSubmittedQueue()
  await AsyncStorage.setItem('some-other-key', '1')

  expect(await wipeDeviceData('erased')).toBe(true)

  const saved = JSON.parse((await AsyncStorage.getItem('submitted-queue'))!)
  expect(saved.state.entries.map((e: QueuedSubmission) => e.id)).toEqual([
    'kept',
  ])
  expect(await AsyncStorage.getItem('some-other-key')).toBeNull()
  expect(file('gone').exists).toBe(false)
  expect(file('kept').exists).toBe(true)
})

// Failure caught: wipeDeviceData() without uid keeping every account's queue
// entries and history rows on disk.
it('clears every queue entry, file, and history row when called without a uid', async () => {
  await hydrateSubmittedQueue()
  useSubmittedQueueStore.getState().add(queued('a', 'erased'))
  useSubmittedQueueStore.getState().add(queued('b', 'other'))
  await persistSubmittedQueue()
  await historyRow('row-a', 'erased')
  await historyRow('row-b', 'other')

  expect(await wipeDeviceData()).toBe(true)

  expect(useSubmittedQueueStore.getState().entries).toEqual([])
  expect(await AsyncStorage.getItem('submitted-queue')).toBeNull()
  expect(await rowIds()).toEqual([])
  expect(file('a').exists).toBe(false)
  expect(file('b').exists).toBe(false)
})
