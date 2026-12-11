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
 * Events: tap Download My Data; the server answers a link, fails, answers
 * something that is not a link, or does not answer in time; the browser
 * cannot open it.
 */

const URL = 'https://functions.example.com/exportUserData'
let mockTimeoutMs = 60_000
jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EXPORT_USER_DATA_URL: 'https://functions.example.com/exportUserData',
  get EXPORT_USER_DATA_TIMEOUT_MS() {
    return mockTimeoutMs
  },
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const LINK = {
  url: 'https://storage.example.com/exports/u/copy.json?X-Goog-Signature=abc',
  expiresAt: '2026-12-01T13:00:00.000Z',
}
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
  mockTimeoutMs = 60_000
  await authProvider.signInWithEmail('me@example.com', 'secret')
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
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
  mockTimeoutMs = 50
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
