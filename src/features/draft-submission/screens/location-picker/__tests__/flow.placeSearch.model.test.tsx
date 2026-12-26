import { act, render, screen, userEvent } from '@testing-library/react-native'
import { router } from 'expo-router'
import { http, HttpResponse } from 'msw'
import React from 'react'
import { Platform } from 'react-native'
import { createMachine } from 'xstate'
import { createTestModel } from '@xstate/graph'
import LocationPickerScreen from '@/src/features/draft-submission/screens/location-picker/index'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import {
  CONSENT_VERSION,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import {
  useSubmissionStore,
  type SubmissionDraft,
} from '@/src/shared/hooks/useSubmissionStore'
import { server } from '@/src/test-utils/mswServer'

/**
 * Flow: search for a place in the Map picker (#612)
 * A user setting the Sighting's location types an address or place, picks a
 * suggestion, the map moves there, and they move the pin to the exact spot and
 * confirm. The failures this catches: the feature showing while it is off or
 * where Google's terms forbid it, keystrokes billed outside one session, and
 * Google's own coordinates being saved as the Submission location (its terms
 * limit keeping them to 30 days).
 *
 * States:
 * - ready: map and search field; nothing saved.
 * - searching: "Searching" line while suggestions or a chosen place load.
 * - suggesting: suggestions listed with "Google Maps"; nothing saved.
 * - failed: "Search is unavailable"; map still works; nothing saved.
 * - atPlace: map on the chosen place; Set location off; nothing saved.
 * - adjusted: pin moved by the user; Set location on.
 * - confirmed: the pin's point is the Submission location.
 * Events: type, pick a suggestion, move the map, Set location, service fails.
 */

const URL = 'https://places.test/searchPlaces'
const PLACE = { latitude: 37.5, longitude: -122.5 }
const MOVED = { latitude: 10, longitude: 20 }
const DRAFT: SubmissionDraft = {
  location_source: 'device',
  time_source: 'manual',
  manual_time: '2026-10-21T12:30:00.000Z',
}

let mockCamera: { coordinates: typeof PLACE; zoom: number }

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)

jest.mock('@/src/features/auth/lib', () => ({
  authProvider: { getToken: jest.fn().mockResolvedValue('token') },
}))

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  PLACE_SEARCH_URL: 'https://places.test/searchPlaces',
}))

jest.mock('expo-maps', () => {
  const ReactLocal = jest.requireActual('react')
  const { Pressable } = jest.requireActual('react-native')
  const View = ({
    onCameraMove,
    cameraPosition,
  }: {
    onCameraMove?: (e: unknown) => void
    cameraPosition: typeof mockCamera
  }) => {
    mockCamera = cameraPosition
    return ReactLocal.createElement(Pressable, {
      testID: 'camera-move',
      onPress: () =>
        onCameraMove?.({ coordinates: { latitude: 10, longitude: 20 } }),
    })
  }
  const scheme = { LIGHT: 'light', DARK: 'dark' }
  return {
    GoogleMaps: { View, MapColorScheme: scheme },
    AppleMaps: { View, MapColorScheme: scheme },
  }
})

jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue(null),
}))

const flags = FEATURE_FLAGS as { placeSearch: boolean }
const flagDefault = flags.placeSearch

let requests: Record<string, unknown>[]
let failing: boolean
/** While set, the service answers only once it resolves. */
let held: Promise<void> | null

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
const settle = () => act(() => jest.advanceTimersByTimeAsync(1000))
const searchField = () => screen.queryByLabelText('Search address or place')
const setDisabled = () =>
  screen.getByRole('button', { name: 'Set location' }).props.accessibilityState
    ?.disabled

const search = createMachine({
  id: 'placeSearch',
  initial: 'ready',
  states: {
    ready: { on: { TYPE: 'suggesting', TYPE_WHILE_DOWN: 'failed' } },
    failed: { on: { MOVE: 'adjusted' } },
    suggesting: { on: { PICK: 'atPlace' } },
    atPlace: { on: { SET: 'atPlace', MOVE: 'adjusted' } },
    adjusted: { on: { SET: 'confirmed' } },
    confirmed: {},
  },
})

const unsaved = () => {
  expect(useSubmissionStore.getState().submission).toEqual(DRAFT)
  expect(router.back).not.toHaveBeenCalled()
}

const testParams = {
  states: {
    ready: () => {
      expect(searchField()).toBeOnTheScreen()
      unsaved()
    },
    suggesting: () => {
      expect(screen.getByText('Pier 39, San Francisco')).toBeOnTheScreen()
      expect(screen.getByText('Google Maps')).toBeOnTheScreen()
      unsaved()
    },
    failed: () => {
      expect(screen.getByText('Search is unavailable')).toBeOnTheScreen()
      unsaved()
    },
    atPlace: () => {
      expect(mockCamera.coordinates).toEqual(PLACE)
      expect(screen.queryByText('Pier 39, San Francisco')).toBeNull()
      expect(setDisabled()).toBe(true)
      unsaved()
    },
    adjusted: () => {
      expect(setDisabled()).toBeFalsy()
      unsaved()
    },
    confirmed: () => {
      expect(useSubmissionStore.getState().submission).toMatchObject({
        location_source: 'pin',
        ...MOVED,
        accuracy: null,
      })
      expect(router.back).toHaveBeenCalledTimes(1)
    },
  },
  events: {
    TYPE: async () => {
      await user().type(searchField()!, 'pier')
      await settle()
    },
    TYPE_WHILE_DOWN: async () => {
      failing = true
      await user().type(searchField()!, 'pier')
      await settle()
    },
    PICK: async () => {
      await user().press(screen.getByText('Pier 39, San Francisco'))
      await settle()
    },
    MOVE: async () => {
      await user().press(screen.getByTestId('camera-move'))
    },
    SET: async () => {
      await user().press(screen.getByText('Set location'))
    },
  },
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.replaceProperty(Platform, 'OS', 'android')
  flags.placeSearch = true
  requests = []
  failing = false
  held = null
  useConsentStore.setState({ accepted: true, acceptedVersion: CONSENT_VERSION })
  useSubmissionStore.setState({ submission: { ...DRAFT } })
  server.use(
    http.post(URL, async ({ request }) => {
      const { data } = (await request.json()) as {
        data: Record<string, unknown>
      }
      requests.push(data)
      await held
      if (failing) return new HttpResponse(null, { status: 429 })
      return HttpResponse.json({
        result:
          data.action === 'locate'
            ? { location: PLACE }
            : {
                suggestions: [
                  { placeId: 'abc', text: 'Pier 39, San Francisco' },
                ],
              },
      })
    }),
  )
})

afterEach(() => {
  flags.placeSearch = flagDefault
  jest.useRealTimers()
})

describe('Place search (model-based)', () => {
  const model = createTestModel(search)

  it.each([
    [
      'search, move to the spot, confirm',
      ['TYPE', 'PICK', 'SET', 'MOVE', 'SET'],
    ],
    ['a failed search leaves the map usable', ['TYPE_WHILE_DOWN', 'MOVE']],
  ])('%s', async (_name, events) => {
    await render(<LocationPickerScreen />)
    const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
    await path.test(testParams)
  })
})

const searching = () => screen.queryByText('Searching…')

function holdService() {
  let release = () => {}
  held = new Promise((resolve) => (release = resolve))
  return async () => {
    release()
    await settle()
  }
}

it.each([
  ['lands', false],
  ['fails', true],
])(
  'shows the searching line until the chosen place %s',
  async (_name, fails) => {
    await render(<LocationPickerScreen />)
    let answer = holdService()
    await user().type(searchField()!, 'pier')
    await settle()
    expect(searching()).toBeOnTheScreen()
    await answer()
    expect(searching()).toBeNull()

    answer = holdService()
    failing = fails
    await user().press(screen.getByText('Pier 39, San Francisco'))
    expect(searching()).toBeOnTheScreen()
    await answer()
    expect(searching()).toBeNull()
  },
)

// Failure caught: TalkBack missing a live region mounted with its message.
it('announces from a live region that was there before the search', async () => {
  await render(<LocationPickerScreen />)
  const region = screen.getByTestId('place-search-status')
  expect(region.props.accessibilityLiveRegion).toBe('polite')
  expect(region).toBeEmptyElement()

  const answer = holdService()
  await user().type(searchField()!, 'pier')
  await settle()
  expect(screen.getByTestId('place-search-status')).toHaveTextContent(
    'Searching…',
  )
  await answer()
})

it('leaves listed suggestions alone while the next ones load', async () => {
  await render(<LocationPickerScreen />)
  await user().type(searchField()!, 'pie')
  await settle()
  holdService()
  await user().type(searchField()!, 'r')
  await settle()
  expect(requests).toHaveLength(2)
  expect(searching()).toBeNull()
})

it('sends one debounced request, and one session through to the location', async () => {
  await render(<LocationPickerScreen />)

  await user().type(searchField()!, 'pie')
  await user().type(searchField()!, 'r')
  await settle()
  await user().press(screen.getByText('Pier 39, San Francisco'))
  await settle()

  expect(requests.map((r) => r.action)).toEqual(['suggest', 'locate'])
  expect(requests[0].sessionToken).toBe(requests[1].sessionToken)

  await user().type(searchField()!, 'dock')
  await settle()
  expect(requests[2].sessionToken).not.toBe(requests[0].sessionToken)
})

it('asks nothing for fewer than three characters', async () => {
  await render(<LocationPickerScreen />)
  await user().type(searchField()!, 'pi')
  await settle()
  expect(requests).toEqual([])
})

it('ships with the flag off', () => {
  expect(flagDefault).toBe(false)
})

it.each([
  ['the flag is off', () => (flags.placeSearch = false)],
  // Google forbids Places content with a non-Google map.
  ['the map is Apple Maps', () => jest.replaceProperty(Platform, 'OS', 'ios')],
  [
    'the disclosure is not accepted',
    () => useConsentStore.setState({ accepted: false, acceptedVersion: null }),
  ],
])('has no search field when %s', async (_name, arrange) => {
  arrange()
  await render(<LocationPickerScreen />)
  expect(searchField()).toBeNull()
  expect(screen.getByText('Set location')).toBeOnTheScreen()
})
