import {
  handlePlaceSearch,
  resetPlaceSearchRateLimits,
  type PlaceSearchPorts,
} from '../placeSearch'

// The failures these guard: an anonymous caller spending the project's money,
// the proxy relaying arbitrary Places calls, a session that never closes (each
// keystroke then bills on its own), and a field mask that moves the Details
// call to a dearer SKU.

const SESSION = '3519edfe-0f75-4a30-bfe4-7cbd89340b2c'
const auth = { uid: 'uid-1', token: {} }
const mockFetch = jest.fn()

const ports: PlaceSearchPorts = {
  apiKey: () => 'test-key',
  fetch: mockFetch as unknown as typeof fetch,
}

const answer = (status: number, body: unknown) =>
  mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status }))

const call = (data: unknown, caller: typeof auth | undefined = auth) =>
  handlePlaceSearch({ auth: caller, data }, ports)

const headers = () =>
  mockFetch.mock.calls[0][1].headers as Record<string, string>

beforeEach(() => {
  mockFetch.mockReset()
  resetPlaceSearchRateLimits()
})

it('refuses a caller who is not signed in, without calling Google', async () => {
  await expect(
    handlePlaceSearch(
      {
        data: { action: 'suggest', input: 'park', sessionToken: SESSION },
      },
      ports,
    ),
  ).rejects.toMatchObject({ code: 'unauthenticated' })
  expect(mockFetch).not.toHaveBeenCalled()
})

it.each([
  ['an unknown action', { action: 'nearby', sessionToken: SESSION }],
  [
    'too short an input',
    { action: 'suggest', input: 'pa', sessionToken: SESSION },
  ],
  [
    'too long an input',
    { action: 'suggest', input: 'p'.repeat(201), sessionToken: SESSION },
  ],
  ['no session token', { action: 'suggest', input: 'park' }],
  [
    'a place id that reaches another path',
    {
      action: 'locate',
      placeId: '../places:searchText',
      sessionToken: SESSION,
    },
  ],
  [
    'a bias off the globe',
    {
      action: 'suggest',
      input: 'park',
      sessionToken: SESSION,
      bias: { latitude: 91, longitude: 0 },
    },
  ],
])('rejects %s, without calling Google', async (_name, data) => {
  await expect(call(data)).rejects.toMatchObject({ code: 'invalid-argument' })
  expect(mockFetch).not.toHaveBeenCalled()
})

it('suggests places within the session, keeping only id and text', async () => {
  answer(200, {
    suggestions: [
      { placePrediction: { placeId: 'abc', text: { text: 'Pier 39' } } },
      { queryPrediction: { text: { text: 'piers' } } },
    ],
  })

  await expect(
    call({
      action: 'suggest',
      input: 'pier',
      sessionToken: SESSION,
      bias: { latitude: 1, longitude: 2 },
      includedRegionCodes: ['ZZ'],
    }),
  ).resolves.toEqual({ suggestions: [{ placeId: 'abc', text: 'Pier 39' }] })

  const [url, init] = mockFetch.mock.calls[0]
  expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete')
  expect(headers()['X-Goog-Api-Key']).toBe('test-key')
  expect(init.signal).toBeInstanceOf(AbortSignal)
  expect(JSON.parse(init.body)).toEqual({
    input: 'pier',
    sessionToken: SESSION,
    locationBias: {
      circle: { center: { latitude: 1, longitude: 2 }, radius: 50000 },
    },
  })
})

it('closes the session with a location-only Place Details call', async () => {
  answer(200, { location: { latitude: 3, longitude: 4 } })

  await expect(
    call({ action: 'locate', placeId: 'ChIJ_a-1', sessionToken: SESSION }),
  ).resolves.toEqual({ location: { latitude: 3, longitude: 4 } })

  expect(mockFetch.mock.calls[0][0]).toBe(
    `https://places.googleapis.com/v1/places/ChIJ_a-1?sessionToken=${SESSION}`,
  )
  expect(headers()['X-Goog-FieldMask']).toBe('location')
})

it.each([
  [429, 'resource-exhausted'],
  [403, 'unavailable'],
  [500, 'unavailable'],
])('answers a Google %i as %s, logging no input', async (status, code) => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  answer(status, { error: { message: 'secret street' } })

  await expect(
    call({ action: 'suggest', input: 'secret street', sessionToken: SESSION }),
  ).rejects.toMatchObject({ code })
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret street')
  log.mockRestore()
})

it('answers a network failure as unavailable', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  mockFetch.mockRejectedValue(new Error('down'))

  await expect(
    call({ action: 'suggest', input: 'park', sessionToken: SESSION }),
  ).rejects.toMatchObject({ code: 'unavailable' })
  log.mockRestore()
})

it('rate-limits a single uid past 30 requests per minute', async () => {
  let time = 1_000_000
  const timedPorts: PlaceSearchPorts = { ...ports, now: () => time }
  mockFetch.mockImplementation(
    async () =>
      new Response(JSON.stringify({ suggestions: [] }), { status: 200 }),
  )

  for (let i = 0; i < 30; i += 1) {
    await handlePlaceSearch(
      {
        auth,
        data: { action: 'suggest', input: 'park', sessionToken: SESSION },
      },
      timedPorts,
    )
  }

  await expect(
    handlePlaceSearch(
      {
        auth,
        data: { action: 'suggest', input: 'park', sessionToken: SESSION },
      },
      timedPorts,
    ),
  ).rejects.toMatchObject({ code: 'resource-exhausted' })

  time += 60_001
  await expect(
    handlePlaceSearch(
      {
        auth,
        data: { action: 'suggest', input: 'park', sessionToken: SESSION },
      },
      timedPorts,
    ),
  ).resolves.toEqual({ suggestions: [] })
})
