import { renderHook, waitFor } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { rawJpegSupported } from '@/modules/native-identification-camera'
import { useRawJpegCheck } from '@/src/features/camera-control/hooks/useRawJpegCheck'
import { useCameraCapabilityStore } from '@/src/shared/hooks/useCameraCapabilityStore'

// The native module is the boundary: Jest has no camera to ask.
jest.mock('@/modules/native-identification-camera', () => ({
  isNativeIdentificationCameraAvailable: () => true,
  rawJpegSupported: jest.fn(),
}))

const supported = () => useCameraCapabilityStore.getState().rawJpegSupported

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android')
})

/**
 * Catches: Settings naming the file type wrong before the camera first
 * opens (the startup check never landing), and a late startup answer
 * overwriting what a live camera session already reported.
 */
it('records the startup answer', async () => {
  jest.mocked(rawJpegSupported).mockResolvedValue(true)

  await renderHook(() => useRawJpegCheck())

  await waitFor(() => expect(supported()).toBe(true))
})

it('keeps a live session answer that arrived first', async () => {
  let answer: (value: boolean) => void = () => {}
  jest
    .mocked(rawJpegSupported)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)))

  await renderHook(() => useRawJpegCheck())
  await waitFor(() => expect(rawJpegSupported).toHaveBeenCalled())
  useCameraCapabilityStore.getState().setRawJpegSupported(false)
  answer(true)

  await waitFor(() => expect(rawJpegSupported).toHaveBeenCalledTimes(1))
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(supported()).toBe(false)
})

it('does not ask on iOS', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios')

  await renderHook(() => useRawJpegCheck())

  expect(rawJpegSupported).not.toHaveBeenCalled()
  expect(supported()).toBeNull()
})
