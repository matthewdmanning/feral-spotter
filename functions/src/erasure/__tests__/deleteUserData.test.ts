import { handleDeleteUserData } from '../deleteUserData'
import type { UserDataDeletionPorts } from '../deleteUserData'

/**
 * #537's rules, at the callable: only a caller who signed in moments ago can
 * delete, only their own data goes (the uid is the token's), the fence goes
 * first and its IDs reach the backup purge, and a failing step stops the
 * ones after it so a retry still finds what it must delete. Analytics
 * advances the epoch first, then erases every earlier epoch's id, so the
 * account never goes on under an id that may already be erased.
 */

const NOW = 1_800_000_000
const FENCED = ['admitted', 'stored']

function fakeStore(failAt?: string, epoch = 0) {
  const calls: { step: string; uid: string; ids?: string[] }[] = []
  const step = (name: string) => async (uid: string, ids?: string[]) => {
    calls.push({ step: name, uid, ...(ids ? { ids } : {}) })
    if (failAt === name) throw new Error(`${name} down`)
  }
  const store: UserDataDeletionPorts = {
    fenceSubmissions: async (uid) => {
      await step('fence')(uid)
      return FENCED
    },
    purgeUserSubmissionBackups: step('backups'),
    deleteUserSubmissions: step('submissions'),
    exports: { deleteAll: step('exports') },
    analytics: {
      erasePersons: async (ids) => {
        calls.push({ step: 'analytics', uid: 'u1', ids })
        if (failAt === 'analytics') throw new Error('analytics down')
      },
    },
    analyticsEpoch: async () => epoch,
    advanceAnalyticsEpoch: async (uid, from) => {
      calls.push({ step: 'advance', uid, ids: [String(from)] })
      if (failAt === 'advance') throw new Error('advance down')
      return from + 1
    },
  }
  return { store, calls }
}

const request = (data: unknown, authTime = NOW - 60) => ({
  auth: { uid: 'u1', token: { email: 'me@x.com', auth_time: authTime } },
  data,
})

it('fences, purges backups with the fenced IDs, deletes Submissions, then erases analytics, for the token uid only', async () => {
  const { store, calls } = fakeStore()
  await expect(
    // A uid or path in the request is not trusted.
    handleDeleteUserData(
      request({ uid: 'someone-else', prefix: 'submissions/' }),
      store,
      NOW,
    ),
  ).resolves.toEqual({ deleted: true, analyticsEpoch: 1 })
  // No retireUploadIdentity or organization step: the account carries on.
  expect(calls).toEqual([
    { step: 'fence', uid: 'u1' },
    { step: 'backups', uid: 'u1', ids: FENCED },
    { step: 'submissions', uid: 'u1', ids: FENCED },
    { step: 'exports', uid: 'u1' },
    { step: 'advance', uid: 'u1', ids: ['0'] },
    { step: 'analytics', uid: 'u1', ids: ['u1'] },
  ])
})

it('erases every epoch id up to the current one, then answers the advanced epoch', async () => {
  const { store, calls } = fakeStore(undefined, 2)
  await expect(handleDeleteUserData(request({}), store, NOW)).resolves.toEqual({
    deleted: true,
    analyticsEpoch: 3,
  })
  expect(calls.slice(-2)).toEqual([
    { step: 'advance', uid: 'u1', ids: ['2'] },
    { step: 'analytics', uid: 'u1', ids: ['u1', 'u1~1', 'u1~2'] },
  ])
})

it.each([undefined, null, {}])('accepts the empty request %j', async (data) => {
  const { store, calls } = fakeStore()
  await handleDeleteUserData(request(data), store, NOW)
  expect(calls).toHaveLength(6)
})

it.each([
  ['fence', ['fence']],
  ['backups', ['fence', 'backups']],
  ['submissions', ['fence', 'backups', 'submissions']],
  ['exports', ['fence', 'backups', 'submissions', 'exports']],
  ['advance', ['fence', 'backups', 'submissions', 'exports', 'advance']],
  [
    'analytics',
    ['fence', 'backups', 'submissions', 'exports', 'advance', 'analytics'],
  ],
])(
  'stops at a failing %s step, so a retry finds what is left',
  async (failAt, ran) => {
    const { store, calls } = fakeStore(failAt)
    await expect(handleDeleteUserData(request({}), store, NOW)).rejects.toThrow(
      `${failAt} down`,
    )
    expect(calls.map(({ step }) => step)).toEqual(ran)
  },
)

it.each([
  ['signed out', { auth: undefined, data: {} }, 'unauthenticated'],
  ['stale sign-in', request({}, NOW - 3600), 'failed-precondition'],
  [
    'sign-in time missing',
    { auth: { uid: 'u1', token: {} }, data: {} },
    'failed-precondition',
  ],
])('refuses a %s request before any step', async (_label, req, code) => {
  const { store, calls } = fakeStore()
  await expect(handleDeleteUserData(req, store, NOW)).rejects.toMatchObject({
    code,
  })
  expect(calls).toEqual([])
})

it('answers a stale sign-in with the message the app reads', async () => {
  const { store } = fakeStore()
  await expect(
    handleDeleteUserData(request({}, NOW - 3600), store, NOW),
  ).rejects.toMatchObject({ message: 'requires-recent-login' })
})
