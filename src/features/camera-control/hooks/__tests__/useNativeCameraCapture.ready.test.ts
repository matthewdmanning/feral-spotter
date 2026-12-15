import { act, renderHook } from '@testing-library/react-native'
import { useNativeCameraCapture } from '@/src/features/camera-control/hooks/useNativeCameraCapture'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'

jest.mock(
  '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow',
  () => ({
    useCapturedPhotoWorkflow: jest.fn(() => ({})),
  }),
)

jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
}))

jest.mock('@/src/features/auth/lib/useAuth', () => ({
  useAuth: () => ({ user: null }),
}))

jest.mock('@/src/core/location/liveFix', () => ({
  startLocationCapture: jest.fn(async () => undefined),
}))

const mockCaptureEvent = captureEvent as jest.Mock

async function readyProps(nativeEvent: object) {
  useSettingsStore
    .getState()
    .updateSettings({ camera_performance_checks: true })
  mockCaptureEvent.mockClear()
  const { result } = await renderHook(() => useNativeCameraCapture())
  await act(() => {
    result.current.handleCameraReady({ nativeEvent })
  })
  const call = mockCaptureEvent.mock.calls.find(
    ([name]) => name === EVENTS.CAMERA_DEVICE_READY,
  )
  return call?.[1] as Record<string, unknown>
}

describe('useNativeCameraCapture ready event', () => {
  it('names the requested condition when night fell back to low_light', async () => {
    const props = await readyProps({
      fieldCondition: 'low_light',
      requestedFieldCondition: 'night',
    })

    expect(props.field_condition).toBe('low_light')
    expect(props.field_requested_condition).toBe('night')
    expect(props).not.toHaveProperty('requested_field_condition')
  })

  it('omits the requested condition when nothing fell back', async () => {
    const props = await readyProps({ fieldCondition: 'night' })

    expect(props.field_condition).toBe('night')
    expect(props).not.toHaveProperty('field_requested_condition')
  })
})
