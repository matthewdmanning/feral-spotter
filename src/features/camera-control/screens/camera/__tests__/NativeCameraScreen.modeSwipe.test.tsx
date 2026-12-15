import { render } from '@testing-library/react-native'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { GestureHandlerRootView, State } from 'react-native-gesture-handler'
import {
  MODE_SWIPE_TEST_ID,
  NativeCameraScreen,
} from '@/src/features/camera-control/screens/camera/NativeCameraScreen'

/**
 * The mode swipe on the camera preview: left is the next mode, a short drag or
 * a cancelled one is nothing. The capture hook is faked; its own gating (photo
 * being taken, not ready, zoomed) is covered in useNativeCameraCapture.modes.
 */
const mockStep = jest.fn()

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }))
jest.mock('expo-image-picker', () => ({
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
  PermissionStatus: { UNDETERMINED: 'undetermined' },
}))
jest.mock('@/modules/native-identification-camera', () => ({
  NativeIdentificationCameraView: 'NativeIdentificationCameraView',
}))
jest.mock('@/src/features/camera-control/screens/camera/CameraChrome', () => ({
  CameraFlashOverlay: () => null,
  CameraPermissionGate: () => null,
  CameraShutterRow: () => null,
  CameraThumbnailStrip: () => null,
  CameraTopBar: () => null,
}))
jest.mock('@/src/features/camera-control/hooks/useNativeCameraCapture', () => ({
  useNativeCameraCapture: () => ({
    cameraRef: { current: null },
    capturedPhotos: [],
    cameraModes: {
      supported: true,
      modes: [null, 'low_light'],
      selected: null,
      select: jest.fn(),
      step: mockStep,
      disabled: false,
    },
    focus: jest.fn(),
  }),
}))

const swipe = (translationX: number, endState: State = State.END) =>
  fireGestureHandler(getByGestureTestId(MODE_SWIPE_TEST_ID), [
    { state: State.BEGAN },
    { state: State.ACTIVE, translationX },
    { state: endState, translationX },
  ])

const renderScreen = () =>
  render(
    <GestureHandlerRootView>
      <NativeCameraScreen />
    </GestureHandlerRootView>,
  )

beforeEach(() => mockStep.mockClear())

describe('NativeCameraScreen mode swipe', () => {
  it('steps to the next mode on a 64dp drag left and the previous on a drag right', async () => {
    await renderScreen()

    swipe(-70)
    expect(mockStep).toHaveBeenLastCalledWith(1)
    swipe(70)
    expect(mockStep).toHaveBeenLastCalledWith(-1)
  })

  it('does nothing for a short drag', async () => {
    await renderScreen()

    swipe(-40)

    expect(mockStep).not.toHaveBeenCalled()
  })

  it('does nothing when the drag is cancelled, as when a second finger lands', async () => {
    await renderScreen()

    swipe(-90, State.CANCELLED)

    expect(mockStep).not.toHaveBeenCalled()
  })
})
