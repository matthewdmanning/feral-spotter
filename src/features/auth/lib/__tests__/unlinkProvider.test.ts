import { http, HttpResponse } from 'msw'
import { server } from '@/src/test-utils/mswServer'
import { authProvider } from '@/src/features/auth/lib'
import { unlinkProviderOnServer } from '@/src/features/auth/lib/unlinkProvider'

const URL = 'https://functions.example.com/unlinkSignInProvider'

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  UNLINK_PROVIDER_URL: 'https://functions.example.com/unlinkSignInProvider',
}))

/**
 * #400, the app's call to the unlink callable. Catches: a server refusal
 * shown as a generic failure (the user cannot tell "sign in again" from "add
 * your email first"); a lost answer shown as a refusal (the provider may be
 * gone); a stale account (the screen keeps offering the switch) after the
 * provider is unlinked.
 */

let received: { auth: string | null; body: unknown }[]
let refresh: jest.SpyInstance

function answer(status: number, body: unknown) {
  server.use(
    http.post(URL, async ({ request }) => {
      received.push({
        auth: request.headers.get('Authorization'),
        body: await request.json(),
      })
      return HttpResponse.json(body as object, { status })
    }),
  )
}

beforeEach(async () => {
  received = []
  await authProvider.signInWithEmail('cat@example.com', 'secret')
  jest.spyOn(authProvider, 'getToken').mockResolvedValue('fresh-token')
  refresh = jest.spyOn(authProvider, 'refreshUser')
})

it('posts the provider with a refreshed token, then re-publishes the account', async () => {
  answer(200, { result: { unlinked: true } })

  await expect(unlinkProviderOnServer('google')).resolves.toBeUndefined()

  expect(authProvider.getToken).toHaveBeenCalledWith(true)
  expect(received).toEqual([
    { auth: 'Bearer fresh-token', body: { data: { providerId: 'google' } } },
  ])
  expect(refresh).toHaveBeenCalledTimes(1)
})

it('resolves when the server unlinked, even if re-reading the account fails', async () => {
  // The provider is gone: reporting a failure would offer a switch that
  // already happened.
  answer(200, { result: { unlinked: true } })
  refresh.mockRejectedValueOnce(new Error('network'))

  await expect(unlinkProviderOnServer('google')).resolves.toBeUndefined()
})

it('still rejects UNLINK_UNCONFIRMED when re-reading the account fails', async () => {
  server.use(http.post(URL, () => HttpResponse.error()))
  refresh.mockRejectedValueOnce(new Error('network'))

  await expect(unlinkProviderOnServer('google')).rejects.toThrow(
    /^UNLINK_UNCONFIRMED$/,
  )
})

it.each(['requires-recent-login', 'no-fallback', 'email-not-verified'])(
  'rejects with the server refusal %s and leaves the account alone',
  async (message) => {
    answer(400, { error: { status: 'FAILED_PRECONDITION', message } })

    await expect(unlinkProviderOnServer('apple')).rejects.toThrow(
      new RegExp(`^${message}$`),
    )
    expect(refresh).not.toHaveBeenCalled()
  },
)

it('rejects UNLINK_REFUSED for any other error body', async () => {
  answer(401, { error: { status: 'UNAUTHENTICATED', message: 'no auth' } })

  await expect(unlinkProviderOnServer('facebook')).rejects.toThrow(
    /^UNLINK_REFUSED$/,
  )
})

it('rejects UNLINK_UNCONFIRMED when the request never gets an answer, and re-reads the account', async () => {
  server.use(http.post(URL, () => HttpResponse.error()))

  await expect(unlinkProviderOnServer('google')).rejects.toThrow(
    /^UNLINK_UNCONFIRMED$/,
  )
  expect(refresh).toHaveBeenCalledTimes(1)
})

it.each([
  ['an unreadable body', new HttpResponse('<html>', { status: 502 })],
  [
    'success without the unlinked answer',
    HttpResponse.json({ result: {} }, { status: 200 }),
  ],
])('rejects UNLINK_UNCONFIRMED for %s', async (_name, response) => {
  server.use(http.post(URL, () => response))

  await expect(unlinkProviderOnServer('google')).rejects.toThrow(
    /^UNLINK_UNCONFIRMED$/,
  )
})
