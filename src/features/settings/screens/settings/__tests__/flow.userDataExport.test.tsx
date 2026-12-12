import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { delay, http, HttpResponse } from 'msw'
import { Linking } from 'react-native'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { authProvider } from '@/src/features/auth/lib'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { server } from '@/src/test-utils/mswServer'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: Download My Data (ADR-0011)
 * A signed-in user on Privacy and Data taps Download My Data. The server
 * stores a copy of their data and answers a short-lived link; the app opens
 * it in the browser, which downloads the file. Why it matters: the request
 * must carry the user's token and name no account, and a failed request
 * must open nothing and say so.
 *
 * States:
 * - Privacy and Data: "Your Data" card with Download My Data.
 * - Waiting: the button is busy.
 * - Opened: the browser has the link.
 * - Failed: "Could not download data"; nothing opened; the button can be
 *   pressed again.
 * - Left: the user went Back while waiting; nothing opens and nothing is
 *   said.
 * Events: tap Download My Data, once or twice; the server answers a link,
 * fails, answers something that is not a link, or does not answer in time;
 * the token lookup stalls; the user leaves the page; the browser cannot
 * open it.
 */

const URL = 'https://functions.example.com/exportUserData'
let screenView: { unmount: () => void }
jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EXPORT_USER_DATA_URL: 'https://functions.example.com/exportUserData',
  EXPORT_USER_DATA_TIMEOUT_MS: 60_000,
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const LINK = {
  url: 'https://storage.example.com/exports/u/copy.json?X-Goog-Signature=abc',
  expiresAt: '2026-12-01T13:00:00.000Z',
}
/** The mocked constants module, as the export client reads it. */
const shortenTimeout = () =>
  jest.replaceProperty(
    jest.requireMock<{ EXPORT_USER_DATA_TIMEOUT_MS: number }>(
      '@/src/shared/config/constants',
    ),
    'EXPORT_USER_DATA_TIMEOUT_MS',
    50,
  )
const dialog = () => useUIStore.getState().dialog

let requests: { auth: string | null; body: unknown }[]
function answer(reply: () => Response | Promise<Response>) {
  server.use(
    http.post(URL, async ({ request }) => {
      requests.push({
        auth: request.headers.get('Authorization'),
        body: await request.json(),
      })
      return reply()
    }),
  )
}

const download = () =>
  userEvent.press(screen.getByRole('button', { name: 'Download My Data' }))

beforeEach(async () => {
  requests = []
  await authProvider.signInWithEmail('me@example.com', 'secret')
  screenView = await render(<PrivacyScreen />, {
    wrapper: queryWrapper().wrapper,
  })
})

afterEach(() => authProvider.signOut())

it('opens the server’s link, asked for with the token and no account named', async () => {
  const open = jest.spyOn(Linking, 'openURL')
  answer(() => HttpResponse.json({ result: LINK }))

  await download()

  await waitFor(() => expect(open).toHaveBeenCalledWith(LINK.url))
  expect(open).toHaveBeenCalledTimes(1)
  expect(requests).toEqual([
    { auth: 'Bearer dev-stub-token', body: { data: {} } },
  ])
  expect(dialog()).toBeNull()
})

it.each([
  ['a server failure', () => HttpResponse.json({}, { status: 500 })],
  [
    'an answer that is not a link',
    () => HttpResponse.json({ result: { url: 'javascript:alert(1)' } }),
  ],
  ['a lost answer', () => HttpResponse.error()],
])('%s opens nothing and says so', async (_, reply) => {
  const open = jest.spyOn(Linking, 'openURL')
  answer(reply)

  await download()

  await waitFor(() => expect(dialog()?.title).toBe('Could not download data'))
  expect(open).not.toHaveBeenCalled()
})

it('a link the browser cannot open says so', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no browser'))
  answer(() => HttpResponse.json({ result: LINK }))

  await download()

  await waitFor(() => expect(dialog()?.title).toBe('Could not download data'))
})

it('a server that does not answer in time opens nothing and frees the button', async () => {
  shortenTimeout()
  const open = jest.spyOn(Linking, 'openURL')
  answer(async () => {
    await delay('infinite')
    return HttpResponse.json({ result: LINK })
  })

  await download()

  await waitFor(() => expect(dialog()?.title).toBe('Could not download data'))
  expect(open).not.toHaveBeenCalled()
  expect(
    screen.getByRole('button', { name: 'Download My Data' }),
  ).not.toBeBusy()
})

const button = () => screen.getByRole('button', { name: 'Download My Data' })

/** A server answer held until the test lets it go. */
function heldAnswer() {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  answer(async () => {
    await held
    return HttpResponse.json({ result: LINK })
  })
  return release
}

it('a stalled token lookup also gives up in time', async () => {
  shortenTimeout()
  jest
    .spyOn(authProvider, 'getToken')
    .mockReturnValue(new Promise<string>(() => undefined))

  await download()

  await waitFor(() => expect(dialog()?.title).toBe('Could not download data'))
  expect(requests).toEqual([])
  expect(button()).not.toBeBusy()
})

it('the button is busy while waiting, and a second tap sends no second request', async () => {
  const open = jest.spyOn(Linking, 'openURL')
  const release = heldAnswer()

  await download()
  await waitFor(() => expect(requests).toHaveLength(1))
  expect(button()).toBeBusy()
  await userEvent.press(button())
  release()

  await waitFor(() => expect(open).toHaveBeenCalledTimes(1))
  expect(requests).toHaveLength(1)
  expect(button()).not.toBeBusy()
})

it('leaving the page while waiting opens nothing later and says nothing', async () => {
  const open = jest.spyOn(Linking, 'openURL')
  const release = heldAnswer()

  await download()
  await waitFor(() => expect(requests).toHaveLength(1))
  screenView.unmount()
  release()

  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(open).not.toHaveBeenCalled()
  expect(dialog()).toBeNull()
})
