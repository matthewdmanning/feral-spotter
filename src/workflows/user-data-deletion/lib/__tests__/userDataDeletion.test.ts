import { http, HttpResponse } from 'msw'
import { authProvider } from '@/src/features/auth/lib'
import { server } from '@/src/test-utils/mswServer'
import {
  AmbiguousDeletionError,
  DeletionRefusedError,
  RecentSignInRequiredError,
  deleteUserDataOnServer,
} from '@/src/workflows/user-data-deletion/lib/userDataDeletion'

/**
 * The app's call to `deleteUserData` (#537). Catches: a request that names
 * an account or path (the server reads the uid from the token); a stale
 * sign-in shown as a plain failure instead of asking to confirm again; a
 * lost answer treated as "nothing deleted"; a request sent for another
 * account after a sign-out or switch mid-call.
 */

const URL = 'https://functions.example.com/deleteUserData'

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  DELETE_USER_DATA_URL: 'https://functions.example.com/deleteUserData',
}))

let requests: { authorization: string | null; body: unknown }[]

function answer(respond: () => Response) {
  server.use(
    http.post(URL, async ({ request }) => {
      requests.push({
        authorization: request.headers.get('authorization'),
        body: await request.json(),
      })
      return respond()
    }),
  )
}

let uid: string

beforeEach(async () => {
  requests = []
  await authProvider.signInWithEmail('me@example.com', 'secret')
  uid = authProvider.getCurrentUser()!.uid
})

afterEach(() => authProvider.signOut())

it('sends an empty request with the refreshed token and resolves with the analytics epoch', async () => {
  const token = jest.spyOn(authProvider, 'getToken')
  answer(() =>
    HttpResponse.json({ result: { deleted: true, analyticsEpoch: 1 } }),
  )

  await expect(deleteUserDataOnServer(uid)).resolves.toBe(1)

  expect(token).toHaveBeenCalledWith(true)
  expect(requests).toEqual([
    {
      authorization: `Bearer ${await authProvider.getToken()}`,
      body: { data: {} },
    },
  ])
})

it.each([
  ['no epoch', {}],
  ['a damaged epoch', { analyticsEpoch: '2' }],
  ['a negative epoch', { analyticsEpoch: -1 }],
])('%s in the answer reads as epoch 0', async (_label, extra) => {
  answer(() => HttpResponse.json({ result: { deleted: true, ...extra } }))
  await expect(deleteUserDataOnServer(uid)).resolves.toBe(0)
})

it.each([
  [
    'a stale sign-in',
    () =>
      HttpResponse.json(
        { error: { message: 'requires-recent-login' } },
        { status: 400 },
      ),
    RecentSignInRequiredError,
  ],
  [
    'a refusal by the server',
    () =>
      HttpResponse.json({ error: { message: 'INTERNAL' } }, { status: 500 }),
    DeletionRefusedError,
  ],
  [
    'an answer that is not the callable’s',
    () => new HttpResponse('<html>Bad gateway</html>', { status: 502 }),
    AmbiguousDeletionError,
  ],
  ['a lost connection', () => HttpResponse.error(), AmbiguousDeletionError],
])('maps %s to its error', async (_label, respond, expected) => {
  answer(respond)
  await expect(deleteUserDataOnServer(uid)).rejects.toBeInstanceOf(expected)
})

it('sends nothing when the signed-in account is not the one asked about', async () => {
  answer(() => HttpResponse.json({ result: { deleted: true } }))
  await expect(deleteUserDataOnServer('another-uid')).rejects.toThrow(
    'ACCOUNT_CHANGED',
  )
  expect(requests).toEqual([])
})

it('sends nothing when the session ends during the token refresh', async () => {
  answer(() => HttpResponse.json({ result: { deleted: true } }))
  jest.spyOn(authProvider, 'getToken').mockImplementationOnce(async () => {
    await authProvider.signOut()
    return 'different-session-token'
  })
  await expect(deleteUserDataOnServer(uid)).rejects.toThrow('ACCOUNT_CHANGED')
  expect(requests).toEqual([])
})
