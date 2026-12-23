import AsyncStorage from '@react-native-async-storage/async-storage'
import { File, Paths } from 'expo-file-system'
import {
  hydrateSubmittedQueue,
  persistSubmittedQueue,
  useSubmittedQueueStore,
  type QueuedSubmission,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { wipeDeviceData } from '@/src/workflows/account-deletion/lib/accountDeletion'

jest.mock('@/src/features/auth/lib', () => ({
  authProvider: {
    getCurrentUser: () => null,
    onAuthStateChanged: () => () => {},
  },
}))
jest.mock('@/src/core/location/liveFix', () => ({
  stopLocationCapture: jest.fn(),
}))

const file = (id: string) =>
  new File(Paths.document, `submission-queue/${id}/photo.jpg`)

function queued(id: string, uid: string): QueuedSubmission {
  file(id).create({ intermediates: true, overwrite: true })
  return {
    id,
    uid,
    cacheId: `row-${id}`,
    submission: { location_type: 'device', time_type: 'device' },
    cats: [],
    boxes: {},
    photos: [],
    sharing: null,
    declines: null,
    status: 'waiting',
    attempts: 0,
  }
}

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
