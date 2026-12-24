import { act, render, screen } from '@testing-library/react-native'
import React from 'react'
import { AppState, Linking, Platform, type AppStateStatus } from 'react-native'
import { createMachine } from 'xstate'
import { createTestModel } from '@xstate/graph'
import {
  __resetLocationCaptureForTests,
  getLocationCaptureState,
} from '@/src/core/location/liveFix'
import { startCameraLiveFix } from '@/src/features/camera-control/hooks/startCameraLiveFix'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { AlertHost } from '@/src/shared/ui/organisms/AlertHost'
import { pressDialogButton } from '@/src/test-utils/dialog'

/**
 * Flow: Location access lost, then asked for again (#611)
 * A user opens the Camera after losing Location access. If the app's
 * permission was revoked, the app asks again: with the OS prompt while the OS
 * still allows one, else with its own dialog that leads to Settings. If
 * Location is off for the whole device, a different dialog leads to the
 * system Location setting. Saying no never blocks anything; the Map picker
 * stays the fallback. The failure this catches: a lost Live fix goes
 * unnoticed and Sightings arrive with no location.
 *
 * States:
 * - closed: Camera not opened; nothing asked.
 * - capturing: access is fine; no dialog; a Live fix is being watched.
 * - refused: the user said no to the OS prompt; no second dialog; no watch.
 * - appAsking: "Location permission is off" dialog.
 * - deviceAsking: "Device location is off" dialog.
 * - inSettings: the user is in system settings.
 * - declined: dialog dismissed; no watch; the next visit asks again.
 * Events: open the Camera (with each kind of access), Not now, Open Settings,
 * return to the app with access granted.
 */

const mockGet = jest.fn()
const mockRequest = jest.fn()
const mockServices = jest.fn()
const mockWatch = jest.fn()

// A physical device, so a dev build's emulator stub does not replace the watch.
jest.mock('expo-device', () => ({ isDevice: true }))

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  getForegroundPermissionsAsync: () => mockGet(),
  requestForegroundPermissionsAsync: () => mockRequest(),
  hasServicesEnabledAsync: () => mockServices(),
  watchPositionAsync: (...args: unknown[]) => mockWatch(...args),
}))

const response = (granted: boolean, canAskAgain = true) => ({
  status: granted ? 'granted' : 'denied',
  granted,
  canAskAgain,
  expires: 'never',
  android: { accuracy: granted ? 'fine' : 'none' },
})

const DENIED_TITLE = 'Location permission is off'
const DEVICE_TITLE = 'Device location is off'

let appStateListeners: ((state: AppStateStatus) => void)[] = []
let sendIntent: jest.SpyInstance
let openSettings: jest.SpyInstance

const openCamera = () => act(() => startCameraLiveFix())

const accessLost = createMachine({
  id: 'locationAccessLost',
  initial: 'closed',
  states: {
    closed: {
      on: {
        OPEN_REVOKED_ASKABLE_ALLOW: 'capturing',
        OPEN_REVOKED_ASKABLE_DENY: 'refused',
        OPEN_REVOKED_BLOCKED: 'appAsking',
        OPEN_DEVICE_OFF: 'deviceAsking',
      },
    },
    capturing: {},
    refused: {},
    appAsking: {
      on: { NOT_NOW: 'declined', OPEN_APP_SETTINGS: 'inSettings' },
    },
    deviceAsking: {
      on: {
        NOT_NOW: 'declined',
        OPEN_LOCATION_SETTINGS: 'inLocationSettings',
      },
    },
    inSettings: { on: { RETURN_GRANTED: 'capturing' } },
    inLocationSettings: {},
    declined: { on: { OPEN_REVOKED_BLOCKED: 'appAsking' } },
  },
})

const testParams = {
  states: {
    closed: () => {
      expect(mockRequest).not.toHaveBeenCalled()
      expect(useUIStore.getState().dialog).toBeNull()
    },
    capturing: () => {
      expect(screen.queryByText(DENIED_TITLE)).toBeNull()
      expect(mockWatch).toHaveBeenCalledTimes(1)
      expect(getLocationCaptureState().status).toBe('pending')
    },
    refused: () => {
      expect(mockRequest).toHaveBeenCalledTimes(1)
      expect(useUIStore.getState().dialog).toBeNull()
      expect(mockWatch).not.toHaveBeenCalled()
    },
    appAsking: () => {
      expect(screen.getByText(DENIED_TITLE)).toBeTruthy()
      expect(screen.queryByText(DEVICE_TITLE)).toBeNull()
      expect(mockWatch).not.toHaveBeenCalled()
    },
    deviceAsking: () => {
      expect(screen.getByText(DEVICE_TITLE)).toBeTruthy()
      expect(screen.queryByText(DENIED_TITLE)).toBeNull()
    },
    inSettings: () => {
      expect(openSettings).toHaveBeenCalledTimes(1)
      expect(sendIntent).not.toHaveBeenCalled()
    },
    inLocationSettings: () => {
      expect(sendIntent).toHaveBeenCalledWith(
        'android.settings.LOCATION_SOURCE_SETTINGS',
      )
      expect(openSettings).not.toHaveBeenCalled()
    },
    declined: () => {
      expect(useUIStore.getState().dialog).toBeNull()
      expect(openSettings).not.toHaveBeenCalled()
      expect(sendIntent).not.toHaveBeenCalled()
    },
  },
  events: {
    OPEN_REVOKED_ASKABLE_ALLOW: async () => {
      mockGet.mockResolvedValue(response(false))
      // As the OS does: once granted, a later read says so.
      mockRequest.mockImplementation(async () => {
        mockGet.mockResolvedValue(response(true))
        return response(true)
      })
      await openCamera()
    },
    OPEN_REVOKED_ASKABLE_DENY: async () => {
      mockGet.mockResolvedValue(response(false))
      mockRequest.mockResolvedValue(response(false, false))
      await openCamera()
    },
    OPEN_REVOKED_BLOCKED: async () => {
      mockGet.mockResolvedValue(response(false, false))
      mockRequest.mockResolvedValue(response(false, false))
      await openCamera()
    },
    OPEN_DEVICE_OFF: async () => {
      mockGet.mockResolvedValue(response(true))
      mockServices.mockResolvedValue(false)
      await openCamera()
    },
    NOT_NOW: async () => {
      await act(() => pressDialogButton('Not now'))
    },
    OPEN_APP_SETTINGS: async () => {
      await act(() => pressDialogButton('Open Settings'))
    },
    OPEN_LOCATION_SETTINGS: async () => {
      await act(() => pressDialogButton('Open Settings'))
    },
    RETURN_GRANTED: async () => {
      mockGet.mockResolvedValue(response(true))
      await act(async () => {
        appStateListeners.forEach((listener) => listener('active'))
      })
    },
  },
}

describe('Location access lost (model-based)', () => {
  beforeEach(async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    appStateListeners = []
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_, listener) => {
        appStateListeners.push(listener)
        return {
          remove: () => {
            appStateListeners = appStateListeners.filter((l) => l !== listener)
          },
        } as ReturnType<typeof AppState.addEventListener>
      })
    openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
    sendIntent = jest.spyOn(Linking, 'sendIntent').mockResolvedValue()
    mockGet.mockReset()
    mockRequest.mockReset()
    mockServices.mockReset().mockResolvedValue(true)
    mockWatch.mockReset().mockResolvedValue({ remove: jest.fn() })
    useUIStore.setState({ dialog: null })
    useConsentStore.setState({
      accepted: true,
      acceptedVersion: CONSENT_VERSION,
    })
    __resetLocationCaptureForTests()
    await render(<AlertHost />)
  })

  afterEach(() => __resetLocationCaptureForTests())

  const model = createTestModel(accessLost)

  const journeys = [
    [
      'revoked, still askable: the OS asks again',
      ['OPEN_REVOKED_ASKABLE_ALLOW'],
    ],
    [
      'a refusal at the OS prompt is final for now',
      ['OPEN_REVOKED_ASKABLE_DENY'],
    ],
    [
      'blocked: the app asks, Settings, granted, capture starts',
      ['OPEN_REVOKED_BLOCKED', 'OPEN_APP_SETTINGS', 'RETURN_GRANTED'],
    ],
    [
      'blocked and declined: asks again on the next visit',
      ['OPEN_REVOKED_BLOCKED', 'NOT_NOW', 'OPEN_REVOKED_BLOCKED'],
    ],
    [
      'device Location off: sent to the system setting',
      ['OPEN_DEVICE_OFF', 'OPEN_LOCATION_SETTINGS'],
    ],
    ['device Location off, declined', ['OPEN_DEVICE_OFF', 'NOT_NOW']],
  ] as const

  it.each(journeys)('%s', async (_name, events) => {
    const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
    await path.test(testParams)
  })

  // The Google "turn on location" dialog would stack on the app's own.
  it('suppresses the OS settings dialog while device Location is off', async () => {
    mockGet.mockResolvedValue(response(true))
    mockServices.mockResolvedValue(false)
    await openCamera()
    expect(mockWatch.mock.calls[0][0]).toMatchObject({
      mayShowUserSettingsDialog: false,
    })
  })

  it('still asks when a watch is already running', async () => {
    mockGet.mockResolvedValue(response(true))
    await openCamera()
    mockServices.mockResolvedValue(false)
    await openCamera()
    expect(screen.getByText(DEVICE_TITLE)).toBeTruthy()
    expect(mockWatch).toHaveBeenCalledTimes(1)
  })

  it('never asks without the data-collection disclosure', async () => {
    useConsentStore.setState({ accepted: false, acceptedVersion: null })
    mockServices.mockResolvedValue(false)
    await openCamera()
    expect(mockRequest).not.toHaveBeenCalled()
    expect(useUIStore.getState().dialog).toBeNull()
  })
})
