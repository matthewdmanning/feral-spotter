import {
  startLocationCapture,
  getLocationCaptureState,
  __resetLocationCaptureForTests,
} from '@/src/core/location/liveFix'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

const mockGetForegroundPermissionsAsync = jest.fn()
const mockRequestForegroundPermissionsAsync = jest.fn()
const mockWatchPositionAsync = jest.fn()
const removeMock = jest.fn()

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  getForegroundPermissionsAsync: (...args: unknown[]) =>
    mockGetForegroundPermissionsAsync(...args),
  requestForegroundPermissionsAsync: (...args: unknown[]) =>
    mockRequestForegroundPermissionsAsync(...args),
  watchPositionAsync: (...args: unknown[]) => mockWatchPositionAsync(...args),
}))

describe('startLocationCapture', () => {
  beforeEach(() => {
    __resetLocationCaptureForTests()
    useConsentStore.setState({ accepted: false, acceptedVersion: null })
    mockWatchPositionAsync.mockResolvedValue({ remove: removeMock })
  })

  afterEach(() => {
    __resetLocationCaptureForTests()
  })

  it('never touches expo-location when consent has not been accepted', async () => {
    await startLocationCapture()

    expect(getLocationCaptureState().status).toBe('idle')
    expect(mockGetForegroundPermissionsAsync).not.toHaveBeenCalled()
    expect(mockWatchPositionAsync).not.toHaveBeenCalled()
  })

  it("stays idle when permission isn't granted", async () => {
    useConsentStore.getState().markAccepted()
    mockGetForegroundPermissionsAsync.mockResolvedValue({ granted: false })

    await startLocationCapture()

    expect(getLocationCaptureState().status).toBe('idle')
    expect(mockWatchPositionAsync).not.toHaveBeenCalled()
  })

  // Only the camera asks (startCameraLiveFix): the automatic stale retry must
  // never pop a system dialog on its own.
  it('never asks the OS for access', async () => {
    useConsentStore.getState().markAccepted()
    mockGetForegroundPermissionsAsync.mockResolvedValue({ granted: false })

    await startLocationCapture()

    expect(mockRequestForegroundPermissionsAsync).not.toHaveBeenCalled()
    expect(getLocationCaptureState().status).toBe('idle')
  })
})
