import { act, renderHook, waitFor } from '@testing-library/react-native'
import { File, Paths } from 'expo-file-system'
import { Asset } from 'expo-media-library'
import { randomUUID } from 'expo-crypto'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useCapturedPhotoWorkflow } from '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'

// The supplied mock helper is outside the package's public exports map.
const { __resetMockFileSystem } = jest.requireActual(
  require
    .resolve('expo-file-system/package.json')
    .replace('package.json', 'mocks/FileSystem.ts'),
)

const mockAssetCreate = jest.fn()
const mockPermissionCheck = jest.fn(async (..._args: unknown[]) => true)
// The gallery save is external: stub the public Asset.create the hook calls.
// (A native-module mock broke when SDK 58 moved expo-media-library's native
// binding, and the hook's contract is this one call, not the binding.) Set
// in beforeEach, because afterEach's restoreAllMocks removes the spy.
jest.mock('@/src/features/permissions/lib/gallerySavePermission', () => ({
  gallerySavePermission: {
    check: (...args: unknown[]) => mockPermissionCheck(...args),
    request: jest.fn(async () => true),
  },
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), navigate: jest.fn() },
  useIsFocused: () => true,
}))
jest.mock('@shopify/flash-list', () => ({ FlashList: 'FlashList' }))
jest.mock('@/src/features/camera-control/components/CameraThumb', () => ({
  CameraThumb: 'CameraThumb',
}))
jest.mock('@/src/features/draft-submission/lib/upload/uploadNewPhoto', () => ({
  cancelQueuedUploads: jest.fn(),
  cancelPhotoUpload: jest.fn(),
  retryPendingUploads: jest.fn(),
  uploadNewPhoto: jest.fn(),
}))

const frame = (uri: string) => ({ uri, width: 100, height: 100 })

beforeEach(async () => {
  jest
    .spyOn(Asset, 'create')
    .mockImplementation((...args) => mockAssetCreate(...args))
  await usePhotoStore.persist.rehydrate()
  usePhotoStore.setState({
    photos: [],
    source: null,
    submissionId: 'test-submission',
  })
  useDraftStartupStore.setState({ phase: 'ready', task: null })
  useSettingsStore.getState().updateSettings({ keep_photos_on_device: true })
  __resetMockFileSystem()
  mockAssetCreate.mockReset()
  mockAssetCreate.mockResolvedValue(undefined)
  mockPermissionCheck.mockReset()
  mockPermissionCheck.mockResolvedValue(true)
  let id = 0
  jest
    .mocked(randomUUID)
    .mockImplementation(() => `photo-${++id}` as ReturnType<typeof randomUUID>)
})

it('keeps preview active during restoration and enables capture before cleanup finishes', async () => {
  useDraftStartupStore.setState({ phase: 'restoring' })
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())
  expect(result.current.isActive).toBe(true)
  expect(result.current.canCapture).toBe(false)

  await act(() => {
    useDraftStartupStore.setState({ phase: 'cleaning' })
  })
  expect(result.current.isActive).toBe(true)
  expect(result.current.canCapture).toBe(true)
  await act(() => {
    result.current.persistCapturedPhoto(
      frame('file:///tmp/field.jpg'),
      'capture',
    )
  })
  expect(usePhotoStore.getState().photos).toHaveLength(1)

  await act(() => {
    useDraftStartupStore.setState({ phase: 'ready' })
  })
  expect(result.current.canCapture).toBe(true)
})

// A Library-picked Submission takes no camera frames: the button is off, and
// a burst frame still in flight is refused rather than added to it.
it('a Library-picked Submission refuses camera capture', async () => {
  usePhotoStore.setState({ source: 'library' })
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())
  expect(result.current.canCapture).toBe(false)
  expect(() =>
    result.current.persistCapturedPhoto(
      frame('file:///tmp/late-frame.jpg'),
      'capture',
    ),
  ).toThrow('Camera capture is not available')
  expect(usePhotoStore.getState().photos).toHaveLength(0)
})

it('uses the current captured photo count for the last thumbnail badge', async () => {
  const { result } = await renderHook(() => {
    const workflow = useCapturedPhotoWorkflow()
    const index = workflow.capturedPhotos.length - 1
    return {
      ...workflow,
      lastBadge:
        index >= 0
          ? (
              workflow.renderItem({
                item: workflow.capturedPhotos[index],
                index,
              }) as any
            ).props.badgeCount
          : 0,
    }
  })

  await act(() => {
    result.current.persistCapturedPhoto(frame('file:///tmp/one.jpg'), 'one')
    result.current.persistCapturedPhoto(frame('file:///tmp/two.jpg'), 'two')
  })
  expect(result.current.lastBadge).toBe(2)

  await act(() => {
    result.current.persistCapturedPhoto(frame('file:///tmp/three.jpg'), 'three')
  })
  expect(result.current.lastBadge).toBe(3)
})

// #453: the camera screen stays mounted below Home after a submit, so its
// strip must follow the draft, not its own list of captures.
it('shows no thumbnails once the draft is cleared, and only new ones after', async () => {
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())
  await act(() => {
    result.current.persistCapturedPhoto(frame('file:///tmp/one.jpg'), 'one')
    result.current.persistCapturedPhoto(frame('file:///tmp/two.jpg'), 'two')
  })
  expect(result.current.capturedPhotos).toHaveLength(2)

  // What a successful submit's teardown does to the photo store.
  await act(() => usePhotoStore.getState().clearPhotos())
  expect(result.current.capturedPhotos).toEqual([])

  usePhotoStore.setState({ submissionId: 'next-submission' })
  await act(() => {
    result.current.persistCapturedPhoto(frame('file:///tmp/three.jpg'), 'three')
  })
  expect(result.current.capturedPhotos).toHaveLength(1)
  expect(result.current.capturedPhotos[0].uri).toBe('file:///tmp/three.jpg')
})

it('holds a removed cache file until an active gallery save finishes', async () => {
  let resolveSave!: () => void
  mockAssetCreate.mockImplementationOnce(
    () => new Promise<void>((resolve) => (resolveSave = resolve)),
  )
  const file = new File(Paths.cache, 'pending.jpg')
  file.create()
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())

  await act(() => {
    result.current.persistCapturedPhoto(frame(file.uri), 'capture')
  })
  const flush = result.current.flushGallerySaves()
  await waitFor(() => expect(mockAssetCreate).toHaveBeenCalledWith(file.uri))
  await act(() => result.current.handleDiscardPhoto('photo-1'))
  expect(usePhotoStore.getState().photos).toEqual([])
  expect(file.exists).toBe(true)

  await act(async () => {
    resolveSave()
    await flush
  })
  expect(file.exists).toBe(false)
})

it.each([
  ['permission denial', false],
  ['permission-check error', new Error('permission check failed')],
])('releases a pending file after %s', async (_case, permissionResult) => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
  if (permissionResult instanceof Error) {
    mockPermissionCheck.mockRejectedValueOnce(permissionResult)
  } else {
    mockPermissionCheck.mockResolvedValueOnce(permissionResult)
  }
  const file = new File(Paths.cache, 'permission.jpg')
  file.create()
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())

  await act(() => {
    result.current.persistCapturedPhoto(frame(file.uri), 'capture')
  })
  await act(async () => {
    await result.current.flushGallerySaves()
  })
  await act(() => result.current.handleDiscardPhoto('photo-1'))

  expect(mockAssetCreate).not.toHaveBeenCalled()
  if (permissionResult instanceof Error) {
    expect(errors).toHaveBeenCalledTimes(1)
    expect(errors).toHaveBeenCalledWith(
      '[useCapturedPhotoWorkflow] gallery permission:',
      permissionResult,
    )
  } else {
    expect(errors).not.toHaveBeenCalled()
  }
  expect(usePhotoStore.getState().photos).toEqual([])
  expect(file.exists).toBe(false)
})

it('releases a pending file when the gallery save fails', async () => {
  const saveError = new Error('save failed')
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
  mockAssetCreate.mockRejectedValueOnce(saveError)
  const file = new File(Paths.cache, 'error.jpg')
  file.create()
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())

  await act(() => {
    result.current.persistCapturedPhoto(frame(file.uri), 'capture')
  })
  await act(async () => {
    await result.current.flushGallerySaves()
  })
  await act(() => result.current.handleDiscardPhoto('photo-1'))

  expect(mockAssetCreate).toHaveBeenCalledWith(file.uri)
  expect(errors).toHaveBeenCalledTimes(1)
  expect(errors).toHaveBeenCalledWith(
    '[useCapturedPhotoWorkflow] Asset.create:',
    saveError,
  )
  expect(usePhotoStore.getState().photos).toEqual([])
  expect(file.exists).toBe(false)
})
