import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import { File, Paths } from 'expo-file-system'
import { router } from 'expo-router'
import { createMachine } from 'xstate'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { confirmResetSubmission } from '@/src/features/draft-submission/hooks/confirmResetSubmission'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionSubmit } from '@/src/features/draft-submission/hooks/useSubmissionSubmit'
import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { discardUnsurvivingDraft } from '@/src/features/draft-submission/lib/draft'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import {
  deleteSubmissionPhoto,
  deleteSubmissionUploads,
  uploadSubmissionMetadata,
  uploadSubmissionPhoto,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import * as cache from '@/src/shared/lib/submissionCache'
import { observedCat } from '@/src/test-utils/catFixtures'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import { queuedSubmission } from '@/src/test-utils/queueFixtures'
import type { PhotoUploadResponse } from '@/src/shared/types'

/**
 * Flow: Finished hands the Sighting to the saved upload queue (#590, #581)
 * The user presses Finished with a photo that has not uploaded, lands on Home
 * at once, and starts over. The submitted Sighting keeps uploading, survives
 * a restart and a failure, and its metadata is sent only after its photos.
 * The failures caught: a lost photo, metadata sent for a missing photo,
 * Reset or another account touching a submitted Sighting.
 *
 * States:
 * - drafting: Sighting Details; one photo file in the app cache.
 * - queued: Home; the draft is empty; the entry owns a copy of the file;
 *   the history row reads Sending; no metadata.
 * - restarted: the same after the app was closed and reopened.
 * - failed: the upload failed; the row reads Failed; files kept; no metadata.
 * - nextDraft / afterReset: a new Sighting made, then thrown away; the entry
 *   is untouched.
 * - otherAccount: another account signed in; nothing is uploaded for it.
 * - sent: metadata sent once; row Submitted; entry and files gone.
 * Events: Finished, restart, upload success, upload failure, retry, start a
 * new Sighting, Reset, account switch and switch back.
 */

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)
jest.mock('@/src/core/location/liveFix', () => ({
  stopLocationCapture: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/analytics', () => ({
  fireAnalyticsEvent: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionPhoto: jest.fn(),
  uploadSubmissionMetadata: jest.fn(async () => {}),
  finalizeSubmissionPhotoMetadata: jest.fn(async () => {}),
  deleteSubmissionPhoto: jest.fn(async () => {}),
  deleteSubmissionUploads: jest.fn(async () => {}),
}))
jest.mock('@/src/features/auth/lib', () => ({
  authProvider: {
    getCurrentUser: () => ({ uid: 'owner' }),
    onAuthStateChanged: () => () => {},
  },
}))

const cacheFile = () => new File(Paths.cache, 'shot.jpg')
const renderSubmit = () => renderHook(() => useSubmissionSubmit())

interface Upload {
  uri: string
  resolve: (result: PhotoUploadResponse) => void
  reject: (error: Error) => void
}
let uploads: Upload[] = []

const entry = () => useSubmittedQueueStore.getState().entries[0]
const row = () => cache.getSubmissionCache('row-1')

async function expectHeld() {
  const [photo] = entry().photos
  expect(photo.uri).toContain(`${Paths.document.uri}`)
  expect(new File(photo.uri).exists).toBe(true)
  expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
  expect(deleteSubmissionUploads).not.toHaveBeenCalledWith(
    'owner',
    'submitted-1',
  )
  expect(deleteSubmissionPhoto).not.toHaveBeenCalled()
}

const landed = {
  cloud_storage_path: 'submissions/owner/submitted-1/photo-0.jpg',
  cloud_storage_url: 'https://cdn.example/photo-0.jpg',
}

const signIn = (uid: string) =>
  useAuthStore.setState({ user: { uid, email: null }, isReady: true })

const machine = createMachine({
  id: 'finishedUploadQueue',
  initial: 'drafting',
  states: {
    drafting: { on: { FINISHED: 'queued' } },
    queued: {
      on: {
        RESTART: 'restarted',
        FAIL: 'failed',
        SUCCEED: 'sent',
        NEW_SIGHTING: 'nextDraft',
        SWITCH_ACCOUNT: 'otherAccount',
      },
    },
    restarted: { on: { SUCCEED: 'sent', FAIL: 'failed' } },
    failed: { on: { RETRY: 'queued' } },
    nextDraft: { on: { RESET: 'afterReset' } },
    afterReset: { on: { SUCCEED: 'sent' } },
    otherAccount: { on: { SWITCH_BACK: 'queued' } },
    sent: {},
  },
})

const testParams = {
  states: {
    drafting: () => {
      expect(usePhotoStore.getState().photos).toHaveLength(1)
      expect(useSubmittedQueueStore.getState().entries).toEqual([])
    },
    queued: async () => {
      await waitFor(() => expect(uploads.length).toBeGreaterThan(0))
      expect(router.dismissTo).toHaveBeenCalledWith('/')
      expect(useUIStore.getState().dialog).toBeNull()
      expect(usePhotoStore.getState().photos).toEqual([])
      expect(useSubmissionStore.getState().cats).toEqual([])
      expect(await cache.getCurrentCacheId()).toBeNull()
      expect((await row())?.status).toBe('Sending')
      expect(cacheFile().exists).toBe(false)
      await expectHeld()
    },
    restarted: async () => {
      await waitFor(() => expect(uploads).toHaveLength(2))
      expect(uploads[1].uri).toBe(entry().photos[0].uri)
      await expectHeld()
    },
    failed: async () => {
      await waitFor(async () => expect((await row())?.status).toBe('Failed'))
      expect(entry().status).toBe('failed')
      expect(entry().attempts).toBe(1)
      await expectHeld()
    },
    nextDraft: async () => {
      expect(usePhotoStore.getState().photos).toHaveLength(1)
      expect(entry().photos).toHaveLength(1)
      await expectHeld()
    },
    afterReset: async () => {
      expect(usePhotoStore.getState().photos).toEqual([])
      expect(entry().photos).toHaveLength(1)
      await expectHeld()
    },
    otherAccount: async () => {
      expect(uploadSubmissionPhoto).toHaveBeenCalledTimes(1)
      await expectHeld()
    },
    sent: async () => {
      await waitFor(async () => expect((await row())?.status).toBe('Submitted'))
      expect(uploadSubmissionMetadata).toHaveBeenCalledTimes(1)
      expect(jest.mocked(uploadSubmissionMetadata).mock.calls[0]).toEqual([
        expect.objectContaining({ photo_paths: [landed.cloud_storage_path] }),
        'owner',
        'submitted-1',
      ])
      expect((await row())?.photos?.[0].cloud_storage_url).toBe(
        landed.cloud_storage_url,
      )
      expect(useSubmittedQueueStore.getState().entries).toEqual([])
      expect(
        new File(Paths.document, 'submission-queue/submitted-1').exists,
      ).toBe(false)
    },
  },
  events: {
    FINISHED: async () => {
      const { result } = await renderSubmit()
      await act(() => result.current.handleDone())
      await pressDialogButton('Submit')
    },
    RESTART: async () => {
      // A closed app loses the running upload and the memory state; only
      // what was saved comes back.
      const saved = (await AsyncStorage.getItem('submitted-queue'))!
      await act(async () => {
        uploads[0].reject(new Error('process ended'))
      })
      await waitFor(() => expect(entry().status).toBe('failed'))
      useSubmittedQueueStore.setState({ entries: [] })
      await AsyncStorage.setItem('submitted-queue', saved)
      await useSubmittedQueueStore.persist.rehydrate()
      await cache.transitionSubmission('row-1', 'Sending')
      await act(async () => {
        void processSubmittedQueue({ retryNow: true })
      })
    },
    SUCCEED: async () => {
      await act(async () => {
        uploads[uploads.length - 1].resolve(landed)
      })
    },
    FAIL: async () => {
      await act(async () => {
        uploads[uploads.length - 1].reject(new Error('offline'))
      })
    },
    RETRY: async () => {
      uploads = []
      await act(async () => {
        void processSubmittedQueue({ retryNow: true })
      })
    },
    NEW_SIGHTING: async () => {
      await act(async () => {
        usePhotoStore.getState().addPhoto(submissionPhoto({ local_id: 'next' }))
      })
    },
    RESET: async () => {
      await act(() => confirmResetSubmission())
      await pressDialogButton('Reset')
    },
    SWITCH_ACCOUNT: async () => {
      signIn('someone-else')
      await act(async () => {
        uploads[0].reject(new Error('storage/unauthorized'))
      })
      await act(() => processSubmittedQueue({ retryNow: true }))
    },
    SWITCH_BACK: async () => {
      signIn('owner')
      uploads = []
      await act(async () => {
        void processSubmittedQueue({ retryNow: true })
      })
    },
  },
}

beforeEach(async () => {
  uploads = []
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.mocked(uploadSubmissionPhoto).mockImplementation(
    (photo) =>
      new Promise((resolve, reject) => {
        uploads.push({ uri: photo.uri, resolve, reject })
      }),
  )
  signIn('owner')
  cacheFile().create({ overwrite: true, intermediates: true })
  usePhotoStore.setState({ submissionId: 'submitted-1' })
  usePhotoStore
    .getState()
    .addPhoto(submissionPhoto({ local_id: 'shot', uri: cacheFile().uri }))
  useSubmissionStore.getState().addCat(observedCat())
  await useSubmittedQueueStore.persist.rehydrate()
  await cache.createSubmissionCache('row-1', {
    location_method: 'device',
    time_method: 'device',
  })
})

afterEach(async () => {
  // Let a pass left waiting on an upload end before the next test.
  await act(async () => {
    useSubmittedQueueStore.setState({ entries: [] })
    uploads.forEach((upload) => upload.reject(new Error('test over')))
    await processSubmittedQueue()
  })
})

describe('Finished and the saved upload queue — model-based test', () => {
  const model = createTestModel(machine)
  const journeys = [
    {
      name: 'Finished, the upload lands, metadata follows',
      events: ['FINISHED', 'SUCCEED'] as const,
    },
    {
      name: 'the app closes and reopens, the upload resumes',
      events: ['FINISHED', 'RESTART', 'SUCCEED'] as const,
    },
    {
      name: 'a failed upload sends nothing and is retried',
      events: ['FINISHED', 'FAIL', 'RETRY', 'SUCCEED'] as const,
    },
    {
      name: 'a new Sighting and its Reset leave the submitted one alone',
      events: ['FINISHED', 'NEW_SIGHTING', 'RESET', 'SUCCEED'] as const,
    },
    {
      name: 'another account uploads nothing; the owner resumes',
      events: ['FINISHED', 'SWITCH_ACCOUNT', 'SWITCH_BACK', 'SUCCEED'] as const,
    },
  ]

  journeys.forEach(({ name, events }) => {
    it(name, async () => {
      const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
      await path.test(testParams)
    })
  })
})

it('start-up drops a draft the queue already owns, keeping its photos', async () => {
  // The app died after saving the entry and before clearing the draft.
  const { photos } = usePhotoStore.getState()
  useSubmittedQueueStore.getState().add(
    queuedSubmission({
      id: 'submitted-1',
      uid: 'owner',
      cacheId: 'row-1',
      submission: useSubmissionStore.getState().submission,
      cats: [observedCat()],
      photos,
    }),
  )
  await discardUnsurvivingDraft(Date.now())
  expect(usePhotoStore.getState().photos).toEqual([])
  expect(await cache.getCurrentCacheId()).toBeNull()
  expect(deleteSubmissionUploads).not.toHaveBeenCalled()
  expect(useSubmittedQueueStore.getState().entries).toHaveLength(1)
})
