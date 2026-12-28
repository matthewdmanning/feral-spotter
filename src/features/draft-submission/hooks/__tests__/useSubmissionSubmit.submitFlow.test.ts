import { useAuthStore } from '@/src/features/auth/lib/authStore'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import {
  getAuth,
  reload,
  sendEmailVerification,
} from '@react-native-firebase/auth'

import { useSubmissionSubmit } from '@/src/features/draft-submission/hooks/useSubmissionSubmit'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import {
  finalizeSubmissionPhotoMetadata,
  uploadSubmissionMetadata,
  uploadSubmissionPhoto,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { UploadAdmissionError } from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import { observedCat } from '@/src/test-utils/catFixtures'
import { setConsent } from '@/src/test-utils/consent'
import { isDraftBusy } from '@/src/features/draft-submission/lib/draft'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { processSubmittedQueue } from '@/src/features/draft-submission/lib/submittedQueue'
import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import * as queue from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)

jest.mock('posthog-react-native', () => ({
  usePostHog: () => null,
}))

jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionMetadata: jest.fn(),
  finalizeSubmissionPhotoMetadata: jest.fn(() => Promise.resolve()),
  uploadSubmissionPhoto: jest.fn(),
}))

const mockStopLocationCapture = jest.fn()
jest.mock('@/src/core/location/liveFix', () => ({
  stopLocationCapture: () => mockStopLocationCapture(),
}))

const photo = submissionPhoto

/** Confirms Finished and waits for the queue to finish its pass. */
async function submit() {
  await pressDialogButton('Submit')
  await act(() => processSubmittedQueue())
}

// #265: zero cats is now a hard block, so every test exercising a
// successful submit needs at least one — this is the default one.
const defaultCat = () =>
  observedCat({
    local_id: 'cat-default',
    photo_local_ids: ['photo-1'],
    photos_reviewed: true,
  })

describe('useSubmissionSubmit submit flow', () => {
  beforeEach(async () => {
    useAuthStore.setState({
      user: { uid: 'uid-owner' } as never,
      isReady: true,
    })
    jest.restoreAllMocks()
    jest.clearAllMocks()
    await AsyncStorage.clear()
    useSubmissionStore.setState({
      cats: [defaultCat()],
      submission: { location_source: 'device', time_source: 'device' },
    })
    usePhotoStore.setState(usePhotoStore.getInitialState(), true)
    usePhotoStore.setState({ submissionId: 'sub-cloud-1' })
    useBoundingBoxStore.setState(useBoundingBoxStore.getInitialState(), true)
    useUIStore.setState(useUIStore.getInitialState(), true)
    setConsent(true)
  })

  // #453: a replace swapped only the top screen, leaving the Camera under the
  // new Home, so Back re-opened the finished flow.
  it('pops back to the existing Home after a send instead of replacing the top screen', async () => {
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-uploaded',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
        }),
      ],
    })
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)
    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await pressDialogButton('Submit')

    expect(router.dismissTo).toHaveBeenCalledWith('/')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('lets an unverified user request a link and retry the same draft after verifying', async () => {
    usePhotoStore.setState({
      photos: [
        photo({
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
        }),
      ],
    })
    const user = {
      uid: 'uid-owner',
      email: 'me@example.test',
      emailVerified: false,
    }
    const auth = { currentUser: user } as ReturnType<typeof getAuth>
    const authMock = jest.mocked(getAuth).mockReturnValue(auth)
    const reloadMock = jest.mocked(reload)
    reloadMock
      .mockResolvedValueOnce(undefined)
      .mockImplementationOnce(async () => {
        user.emailVerified = true
      })
    jest.mocked(sendEmailVerification).mockResolvedValueOnce(undefined)
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)
    try {
      const { result } = await renderHook(() => useSubmissionSubmit())
      await act(() => result.current.handleDone())
      await pressDialogButton('Submit')
      await pressDialogButton('Send verification link')
      expect(sendEmailVerification).toHaveBeenCalledWith(user)
      expect(uploadSubmissionMetadata).not.toHaveBeenCalled()

      await pressDialogButton('OK')
      await act(() => result.current.handleDone())
      await submit()
      expect(uploadSubmissionMetadata).toHaveBeenCalledTimes(1)
    } finally {
      authMock.mockReturnValue({ currentUser: null } as ReturnType<
        typeof getAuth
      >)
    }
  })

  it('uploads a photo marked uploaded without a path again, never sending without it', async () => {
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-uploaded',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
        }),
        // uploaded=true but missing cloud_storage_path — e.g. a race between
        // the upload flag and the cache write completing.
        photo({
          local_id: 'photo-missing-path',
          uploaded: true,
          cloud_storage_url: 'https://cdn/missing-path.jpg',
        }),
      ],
    })
    jest.mocked(uploadSubmissionPhoto).mockResolvedValue({
      cloud_storage_path: 'gs://bucket/again.jpg',
      cloud_storage_url: 'https://cdn/again.jpg',
    })
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(uploadSubmissionMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        photo_paths: ['gs://bucket/uploaded.jpg', 'gs://bucket/again.jpg'],
      }),
      'uid-owner',
      'sub-cloud-1',
    )
    // The background Live-fix reacquire (src/core/location/liveFix.ts) would otherwise
    // keep re-watching every 5 minutes for the rest of the app's lifetime.
    expect(mockStopLocationCapture).toHaveBeenCalled()
  })

  // #264 amendment to ADR-0002: each photo's own Storage object carries
  // location/upload-time/uid and, for a camera capture, its camera settings.
  // Time is not patched there (ADR-0003, 2026-11-24): metadata.json holds it.
  it('finalizes each uploaded photo with the uid, submission location and camera config', async () => {
    const cameraConfig = {
      backend: 'camerax',
      capture_mode: 'maximize_quality',
      field_condition: 'low_light',
    }
    useSubmissionStore.setState({
      submission: {
        location_source: 'pin',
        time_source: 'device',
        latitude: 12.5,
        longitude: -45.5,
        captured_at: '2026-08-01T10:00:00.000Z',
      },
    })
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-uploaded',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
          camera_config: cameraConfig,
        }),
      ],
    })
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(finalizeSubmissionPhotoMetadata).toHaveBeenCalledWith(
      'gs://bucket/uploaded.jpg',
      'uid-owner',
      12.5,
      -45.5,
      cameraConfig,
    )
  })

  // LOGIC-4: a failed Storage-metadata patch must not lose the photo's time.
  it("keeps each photo's time in metadata.json when finalizing one photo rejects", async () => {
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-a',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/a.jpg',
          cloud_storage_url: 'https://cdn/a.jpg',
          captured_at: '2026-08-01T09:45:00.000Z',
        }),
        photo({
          local_id: 'photo-b',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/b.jpg',
          cloud_storage_url: 'https://cdn/b.jpg',
          captured_at: '2026-08-01T09:46:00.000Z',
        }),
      ],
    })
    jest
      .mocked(finalizeSubmissionPhotoMetadata)
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce(undefined)
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(
      jest.mocked(uploadSubmissionMetadata).mock.calls[0][0].photo_times,
    ).toEqual([
      {
        path: 'gs://bucket/a.jpg',
        time_source: 'capture',
        time: '2026-08-01T09:45:00.000Z',
      },
      {
        path: 'gs://bucket/b.jpg',
        time_source: 'capture',
        time: '2026-08-01T09:46:00.000Z',
      },
    ])
    expect(useUIStore.getState().dialog?.title).not.toBe('Sighting Failed')
    expect(isDraftBusy()).toBe(false)
  })

  it("includes each cat's box geometry from useBoundingBoxStore in the uploaded payload", async () => {
    useSubmissionStore.setState({
      cats: [
        {
          local_id: 'cat-1',
          age: 'adult',
          ear_tipped: 'unsure',
          owned_domesticated: 'unsure',
          pattern: 'solid',
          hair_length: 'short',
          color: 'black',
          sex: 'unknown',
          health_label: 'unknown',
          photo_local_ids: ['photo-uploaded'],
          photos_reviewed: true,
        },
      ],
    })
    useBoundingBoxStore.getState().addBox('cat-1', 'photo-uploaded', {
      lowerLeftX: 0.1,
      lowerLeftY: 0.2,
      upperRightX: 0.8,
      upperRightY: 0.9,
    })
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-uploaded',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
        }),
      ],
    })
    jest.mocked(uploadSubmissionMetadata).mockResolvedValue(undefined)

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(uploadSubmissionMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        cats: [
          expect.objectContaining({
            local_id: 'cat-1',
            boxes: [
              {
                photo_local_id: 'photo-uploaded',
                cloud_storage_path: 'gs://bucket/uploaded.jpg',
                lowerLeftX: 0.1,
                lowerLeftY: 0.2,
                upperRightX: 0.8,
                upperRightY: 0.9,
              },
            ],
          }),
        ],
      }),
      'uid-owner',
      'sub-cloud-1',
    )
  })

  // #265: zero cats is a hard block.
  it('blocks submit and shows an error when there are no cats', async () => {
    useSubmissionStore.setState({ cats: [] })
    usePhotoStore.setState({
      photos: [
        photo({
          local_id: 'photo-uploaded',
          uploaded: true,
          cloud_storage_path: 'gs://bucket/uploaded.jpg',
          cloud_storage_url: 'https://cdn/uploaded.jpg',
        }),
      ],
    })

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
    expect(useUIStore.getState().dialog).toEqual(
      expect.objectContaining({
        title: 'Sighting Incomplete',
        message: 'At least one cat observation is required.',
      }),
    )
    expect(useSubmissionStore.getState().cats).toEqual([])
    expect(usePhotoStore.getState().photos).toHaveLength(1)
    expect(result.current.isSubmitting).toBe(false)
    expect(isDraftBusy()).toBe(false)
  })

  // #265: zero photos is a hard block.
  it('blocks submit and shows an error when there are no photos', async () => {
    usePhotoStore.setState({ photos: [] })

    const { result } = await renderHook(() => useSubmissionSubmit())

    await act(() => result.current.handleDone())
    await submit()

    expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
    expect(useUIStore.getState().dialog).toEqual(
      expect.objectContaining({
        title: 'Sighting Incomplete',
        message: 'At least one photo is required.',
      }),
    )
    expect(useSubmissionStore.getState().cats).toEqual([defaultCat()])
    expect(usePhotoStore.getState().photos).toEqual([])
    expect(result.current.isSubmitting).toBe(false)
    expect(isDraftBusy()).toBe(false)
  })

  // A stalled upload holds the queue's one pass: end it before the next test.
  let endStalled: ((error: Error) => void) | undefined
  afterEach(async () => {
    await act(async () => {
      useSubmittedQueueStore.setState({ entries: [] })
      endStalled?.(new Error('test over'))
      await processSubmittedQueue()
    })
  })
  const stalls = () =>
    new Promise<never>((_, reject) => {
      endStalled = reject
    })

  // #581: Finished goes Home whatever happens to the upload; the queue keeps
  // the Sighting and its refusal reason for the Sightings screen.
  it.each([
    ['an upload that stalls', undefined, stalls],
    [
      'a refused upload grant',
      'too_many_open_submissions',
      () =>
        Promise.reject(
          new UploadAdmissionError(429, 'too_many_open_submissions'),
        ),
    ],
  ])('goes Home with no popup on %s', async (_, refusal, upload) => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.mocked(uploadSubmissionPhoto).mockImplementation(upload)
    usePhotoStore.setState({
      photos: [photo({ local_id: 'photo-pending', uploaded: false })],
    })

    const { result } = await renderHook(() => useSubmissionSubmit())
    await act(() => result.current.handleDone())
    await pressDialogButton('Submit')

    expect(router.dismissTo).toHaveBeenCalledWith('/')
    expect(useUIStore.getState().dialog).toBeNull()
    expect(uploadSubmissionMetadata).not.toHaveBeenCalled()
    expect(useSubmittedQueueStore.getState().entries).toHaveLength(1)
    if (refusal) {
      await waitFor(() =>
        expect(useSubmittedQueueStore.getState().entries[0].refusal).toBe(
          refusal,
        ),
      )
    }
  })

  it('keeps the draft and says so, without the raw error, when the Sighting cannot be saved', async () => {
    usePhotoStore.setState({ photos: [photo({ local_id: 'photo-a' })] })
    jest
      .spyOn(queue, 'persistSubmittedQueue')
      .mockRejectedValueOnce(new Error('SQLITE_FULL'))
    jest.mocked(uploadSubmissionPhoto).mockImplementation(stalls)
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const { result } = await renderHook(() => useSubmissionSubmit())
    await act(() => result.current.handleDone())
    await pressDialogButton('Submit')

    expect(useUIStore.getState().dialog).toEqual(
      expect.objectContaining({
        title: 'Sighting Failed',
        message: expect.stringContaining('Your draft is kept'),
      }),
    )
    expect(useUIStore.getState().dialog?.message).not.toContain('SQLITE_FULL')
    expect(usePhotoStore.getState().photos).toHaveLength(1)
    expect(useSubmissionStore.getState().cats).toHaveLength(1)
    expect(useSubmittedQueueStore.getState().entries).toEqual([])
  })
})
