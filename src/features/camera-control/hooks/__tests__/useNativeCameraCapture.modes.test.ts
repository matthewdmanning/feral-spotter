import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useNativeCameraCapture } from '@/src/features/camera-control/hooks/useNativeCameraCapture'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'

// The workflow is the shared capture lifecycle; only what the mode strip meets
// is faked: the flip hook, the taking-photo flag and the capture runner.
const mockWorkflow = { isTakingPhoto: false }
jest.mock(
  '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow',
  () => ({
    useCapturedPhotoWorkflow: jest.fn(
      (options: { onBeforeFlip: () => void }) => ({
        isTakingPhoto: mockWorkflow.isTakingPhoto,
        canCapture: true,
        position: 'back',
        flashMode: 'off',
        flipCamera: options.onBeforeFlip,
        runCapture: async ({ capture }: { capture: () => Promise<void> }) =>
          capture(),
        persistCapturedPhoto: () => ({ width: 10, height: 10 }),
        startPhotoUpload: jest.fn(),
      }),
    ),
  }),
)

jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
  reportError: jest.fn(),
}))

jest.mock('@/src/features/auth/lib/useAuth', () => ({
  useAuth: () => ({ user: null }),
}))

jest.mock('@/src/core/location/liveFix', () => ({
  startLocationCapture: jest.fn(async () => undefined),
}))

const mockCaptureEvent = captureEvent as jest.Mock
const NO_NIGHT = ['low_light', 'distant_motion', 'fine_detail'] as const

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android')
  mockWorkflow.isTakingPhoto = false
  mockCaptureEvent.mockClear()
})

async function readyCamera() {
  const hook = await renderHook(() => useNativeCameraCapture())
  await act(() => {
    hook.result.current.handleCameraReady({
      nativeEvent: { availableFieldConditions: [...NO_NIGHT] },
    })
  })
  return hook
}

describe('useNativeCameraCapture mode strip', () => {
  it('drops the ready flag when a mode is picked and restores it on the next ready event', async () => {
    const { result } = await readyCamera()
    expect(result.current.isCameraReady).toBe(true)

    await act(() => result.current.cameraModes.select('distant_motion'))
    expect(result.current.isCameraReady).toBe(false)
    expect(result.current.fieldCondition).toBe('distant_motion')

    await act(() =>
      result.current.handleCameraReady({
        nativeEvent: {
          availableFieldConditions: [...NO_NIGHT],
          fieldCondition: 'distant_motion',
        },
      }),
    )
    expect(result.current.isCameraReady).toBe(true)
    expect(result.current.cameraModes.selected).toBe('distant_motion')
  })

  it('lists only what the ready event reports, and forgets it when the camera flips', async () => {
    const { result } = await renderHook(() => useNativeCameraCapture())
    await act(() => {
      result.current.handleCameraReady({
        nativeEvent: { availableFieldConditions: ['low_light'] },
      })
    })
    expect(result.current.cameraModes.modes).toEqual([null, 'low_light'])

    await act(() => result.current.flipCamera())

    expect(result.current.isCameraReady).toBe(false)
    expect(result.current.cameraModes.modes).toContain('distant_motion')
  })

  it('adds Night when the late field-conditions event reports it', async () => {
    const { result } = await readyCamera()
    expect(result.current.cameraModes.modes).not.toContain('night')

    await act(() =>
      result.current.handleFieldConditions({
        nativeEvent: { availableFieldConditions: [...NO_NIGHT, 'night'] },
      }),
    )

    expect(result.current.cameraModes.modes).toContain('night')
  })

  it('ignores picks and swipes while a photo is being taken', async () => {
    mockWorkflow.isTakingPhoto = true
    const { result } = await readyCamera()

    await act(() => result.current.cameraModes.select('fine_detail'))
    await act(() => result.current.cameraModes.step(1))

    expect(result.current.cameraModes.disabled).toBe(true)
    expect(result.current.fieldCondition).toBeNull()
  })

  it('ignores picks until the camera is ready', async () => {
    const { result } = await renderHook(() => useNativeCameraCapture())

    await act(() => result.current.cameraModes.select('fine_detail'))

    expect(result.current.cameraModes.disabled).toBe(true)
    expect(result.current.fieldCondition).toBeNull()
  })

  it('blocks the swipe while the preview is zoomed but still takes a chip tap', async () => {
    const { result } = await readyCamera()
    await act(() => {
      result.current.handleCameraZoomChange({ nativeEvent: { zoomed: true } })
    })

    await act(() => result.current.cameraModes.step(1))
    expect(result.current.fieldCondition).toBeNull()

    await act(() => result.current.cameraModes.select('fine_detail'))
    expect(result.current.fieldCondition).toBe('fine_detail')
  })

  it('goes back to the previous mode when the bind after a pick fails', async () => {
    const { result } = await readyCamera()
    await act(() => result.current.cameraModes.select('fine_detail'))

    await act(() => {
      result.current.handleCameraError({ nativeEvent: { message: 'bind' } })
    })

    expect(result.current.fieldCondition).toBeNull()
    expect(result.current.isCameraReady).toBe(false)
  })

  it('sends the chosen mode with photo_captured', async () => {
    const { result } = await readyCamera()
    await act(() => result.current.cameraModes.select('fine_detail'))
    await act(() => {
      result.current.handleCameraReady({
        nativeEvent: {
          availableFieldConditions: [...NO_NIGHT],
          fieldCondition: 'fine_detail',
        },
      })
    })
    result.current.cameraRef.current = {
      capture: jest.fn(async () => ({ uri: 'file:///photo.jpg' })),
    } as never

    await act(() => result.current.handleTakePhoto())

    expect(mockCaptureEvent).toHaveBeenCalledWith(
      EVENTS.PHOTO_CAPTURED,
      expect.objectContaining({ field_condition_selected: 'fine_detail' }),
    )
  })
})
