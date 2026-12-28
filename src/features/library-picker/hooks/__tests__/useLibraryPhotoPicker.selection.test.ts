import { act, renderHook } from '@testing-library/react-native'
import * as ImagePicker from 'expo-image-picker'
import * as Crypto from 'expo-crypto'
import { router } from 'expo-router'
import { Platform } from 'react-native'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { recordUpload } from '@/src/features/draft-submission/lib/upload/draftUploads'
import { uploadNewPhoto } from '@/src/features/draft-submission/lib/upload/uploadNewPhoto'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useLibraryPhotoPicker } from '@/src/features/library-picker/hooks/useLibraryPhotoPicker'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

// Avoid the unrelated hook barrel; keep both persisted stores real.
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }))
jest.mock('@/src/features/draft-submission/lib/upload/uploadNewPhoto', () => ({
  cancelQueuedUploads: jest.fn(),
  cancelPhotoUpload: jest.fn(),
  retryPendingUploads: jest.fn(),
  uploadNewPhoto: jest.fn(),
}))
jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
}))

const assets: ImagePicker.ImagePickerAsset[] = [
  {
    uri: 'file:///picker/one.jpg',
    width: 1200,
    height: 800,
    exif: { DateTime: '2026:10:23 12:30:00' },
  },
  {
    uri: 'file:///picker/two.jpg',
    width: 800,
    height: 1200,
    exif: { DateTime: '2026:10:22 09:00:00' },
  },
]

beforeEach(async () => {
  useDraftStartupStore.setState({ phase: 'ready', task: Promise.resolve() })
  jest.clearAllMocks()
  let nextId = 0
  jest
    .spyOn(Crypto, 'randomUUID')
    .mockImplementation(
      () => `00000000-0000-4000-8000-${String(++nextId).padStart(12, '0')}`,
    )
  await usePhotoStore.persist.rehydrate()
  await useSubmissionStore.persist.rehydrate()
  usePhotoStore.setState({ photos: [], source: null, submissionId: null })
  useSubmissionStore.getState().clearDraft()
  useAuthStore.setState({
    user: { uid: 'picker-user', email: null },
    isReady: true,
  })
  jest.spyOn(ImagePicker, 'getMediaLibraryPermissionsAsync').mockResolvedValue({
    status: ImagePicker.PermissionStatus.GRANTED,
    granted: true,
    canAskAgain: true,
    expires: 'never',
  })
  jest.spyOn(ImagePicker, 'requestMediaLibraryPermissionsAsync')
})

afterEach(() => {
  jest.restoreAllMocks()
  useAuthStore.setState({ user: null })
})

it('waits for cleanup before opening the library picker', async () => {
  let finishCleanup!: () => void
  const task = new Promise<void>((resolve) => {
    finishCleanup = resolve
  })
  useDraftStartupStore.setState({ phase: 'cleaning', task })
  const launch = jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValue({ canceled: true, assets: null })
  const { result } = await renderHook(() => useLibraryPhotoPicker())
  let pick!: Promise<void>
  await act(() => {
    pick = result.current.pickFromLibrary()
  })
  expect(launch).not.toHaveBeenCalled()

  await act(async () => {
    finishCleanup()
    await pick
  })
  expect(launch).toHaveBeenCalledTimes(1)
})

it('keeps a camera capture that arrives while the library picker is open', async () => {
  jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockImplementationOnce(async () => {
      usePhotoStore.getState().addPhoto(
        submissionPhoto({
          local_id: 'field-photo',
          uri: 'file:///camera.jpg',
        }),
      )
      return { canceled: false, assets }
    })
  const { result } = await renderHook(() => useLibraryPhotoPicker())
  await act(async () => {
    await result.current.pickFromLibrary()
  })
  expect(usePhotoStore.getState().source).toBe('camera')
  expect(usePhotoStore.getState().photos.map((p) => p.local_id)).toEqual([
    'field-photo',
  ])
  expect(uploadNewPhoto).not.toHaveBeenCalled()
  expect(router.navigate).not.toHaveBeenCalled()
})

it.each(['android', 'ios'] as const)(
  '%s: selects multiple images into a Library draft using the platform picker',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform)
    const launch = jest
      .spyOn(ImagePicker, 'launchImageLibraryAsync')
      .mockResolvedValue({ canceled: false, assets })
    const { result } = await renderHook(() => useLibraryPhotoPicker())

    await act(async () => result.current.pickFromLibrary())

    // Removing legacy on Android restores the picker reported in #411.
    // iOS must keep its default picker. Both paths must keep multi-select,
    // full quality and EXIF (used for Submission time).
    expect(launch).toHaveBeenCalledWith({
      legacy: platform === 'android',
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 1,
      exif: true,
    })
    expect(
      ImagePicker.requestMediaLibraryPermissionsAsync,
    ).not.toHaveBeenCalled()

    const { photos, source, submissionId } = usePhotoStore.getState()
    expect(source).toBe('library')
    expect(submissionId).toEqual(expect.any(String))
    expect(photos).toHaveLength(2)
    assets.forEach((asset, index) => {
      expect(photos[index]).toEqual(
        expect.objectContaining({
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
          exif: expect.objectContaining({ timestamp: asset.exif?.DateTime }),
        }),
      )
      expect(uploadNewPhoto).toHaveBeenNthCalledWith(
        index + 1,
        photos[index],
        'picker-user',
        submissionId,
        // Records into the draft, or the upload queue after Finished.
        recordUpload,
        expect.any(Function),
      )
    })
    expect(useSubmissionStore.getState().submission).toEqual(
      expect.objectContaining({
        location_source: 'pin',
        time_source: 'device',
        captured_at: new Date(2026, 9, 22, 9, 0, 0).toISOString(),
      }),
    )
    expect(router.navigate).toHaveBeenCalledWith('/submission/create')
  },
)

it('Android: cancel leaves the draft intact; a subsequent pick can add a photo without EXIF', async () => {
  jest.replaceProperty(Platform, 'OS', 'android')
  jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValueOnce({
      canceled: true,
      assets: null,
    })
    .mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picker/no-exif.jpg', width: 640, height: 480 }],
    })
  const initialSubmission = useSubmissionStore.getState().submission
  const { result } = await renderHook(() => useLibraryPhotoPicker())

  await act(async () => result.current.pickFromLibrary())

  expect(usePhotoStore.getState()).toEqual(
    expect.objectContaining({ photos: [], source: null, submissionId: null }),
  )
  expect(useSubmissionStore.getState().submission).toEqual(initialSubmission)
  expect(router.navigate).not.toHaveBeenCalled()
  expect(uploadNewPhoto).not.toHaveBeenCalled()

  await act(async () => result.current.pickFromLibrary())

  expect(usePhotoStore.getState().photos).toHaveLength(1)
  expect(usePhotoStore.getState().source).toBe('library')
  expect(useSubmissionStore.getState().submission).toEqual(
    expect.objectContaining({ location_source: 'pin', time_source: 'manual' }),
  )
  expect(uploadNewPhoto).toHaveBeenCalledTimes(1)
  expect(router.navigate).toHaveBeenCalledTimes(1)
})

it('keeps a Library draft at 10 photos and classifies time over the whole pool', async () => {
  const many = Array.from({ length: 12 }, (_, n) => ({
    uri: `file:///picker/${n}.jpg`,
    width: 100,
    height: 100,
    // The first pick lacks EXIF time; the second has it.
    exif: n < 8 ? undefined : { DateTime: '2026:10:22 09:00:00' },
  }))
  jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValueOnce({ canceled: false, assets: many.slice(0, 8) })
    .mockResolvedValueOnce({ canceled: false, assets: many.slice(8) })
  const { result } = await renderHook(() => useLibraryPhotoPicker())

  await act(async () => result.current.pickFromLibrary())
  await act(async () => result.current.pickFromLibrary())

  // storage.rules rejects an 11th upload; the app must not queue one.
  expect(usePhotoStore.getState().photos).toHaveLength(10)
  // The second pick re-queues un-uploaded photos too (the real queue
  // dedupes); the point is that no eleventh photo is ever queued.
  const queued = new Set(
    jest.mocked(uploadNewPhoto).mock.calls.map(([p]) => p.local_id),
  )
  expect(queued.size).toBe(10)
  expect(useUIStore.getState().dialog?.title).toBe('Photo limit reached')
  // Batch 1 had no EXIF time, so the Submission still needs a manual one.
  expect(useSubmissionStore.getState().submission.time_source).toBe('manual')

  // A full pool does not open the picker at all.
  useUIStore.setState({ dialog: null })
  await act(async () => result.current.pickFromLibrary())
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2)
  expect(useUIStore.getState().dialog?.title).toBe('Photo limit reached')
})

// storage.rules accepts only JPEG, PNG and HEIC/HEIF. Any other format would
// be refused on upload and sit un-uploaded, blocking Submit with no reason.
it('skips photos in formats the bucket refuses, and says so', async () => {
  jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: 'file:///picker/a.jpg',
        width: 1,
        height: 1,
        mimeType: 'image/jpeg',
      },
      {
        uri: 'file:///picker/b.webp',
        width: 1,
        height: 1,
        mimeType: 'image/webp',
      },
      { uri: 'file:///picker/c.gif', width: 1, height: 1 },
      { uri: 'file:///picker/d.HEIC', width: 1, height: 1 },
    ],
  })
  const { result } = await renderHook(() => useLibraryPhotoPicker())
  await act(async () => result.current.pickFromLibrary())

  expect(usePhotoStore.getState().photos.map((p) => p.uri)).toEqual([
    'file:///picker/a.jpg',
    'file:///picker/d.HEIC',
  ])
  expect(uploadNewPhoto).toHaveBeenCalledTimes(2)
  expect(useUIStore.getState().dialog?.title).toBe('Some photos were skipped')
})
