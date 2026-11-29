import { handleDeleteSightings } from '../deleteSightings'
import type { SightingDeletionPorts } from '../deleteSightings'

/**
 * #537's rules, at the callable: only a caller who signed in moments ago can
 * delete, only their own Sightings go (the uid is the token's), backups go
 * before Submissions, and nothing else about the account is touched.
 */

const NOW = 1_800_000_000

function fakeStore(failAt?: string) {
  const calls: { step: string; uid: string; before?: Date }[] = []
  const step = (name: string) => async (uid: string, before?: Date) => {
    calls.push({ step: name, uid, ...(before ? { before } : {}) })
    if (failAt === name) throw new Error(`${name} down`)
  }
  const store: SightingDeletionPorts = {
    deleteUserSubmissions: step('sightings'),
    purgeUserSubmissionBackups: step('backups'),
  }
  return { store, calls }
}

const request = (data: unknown, authTime = NOW - 60) => ({
  auth: { uid: 'u1', token: { email: 'me@x.com', auth_time: authTime } },
  data,
})

it('deletes backups, then Submissions, for the token uid only', async () => {
  const { store, calls } = fakeStore()
  await expect(
    // A uid or path in the request is not trusted.
    handleDeleteSightings(
      request({ uid: 'someone-else', prefix: 'submissions/' }),
      store,
      NOW,
    ),
  ).resolves.toEqual({ deleted: true })
  // No retireUploadIdentity or organization step: the account carries on.
  expect(calls).toEqual([
    { step: 'backups', uid: 'u1', before: new Date((NOW + 1) * 1000) },
    { step: 'sightings', uid: 'u1' },
  ])
})

it.each([undefined, null, {}])('accepts the empty request %j', async (data) => {
  const { store, calls } = fakeStore()
  await handleDeleteSightings(request(data), store, NOW)
  expect(calls).toHaveLength(2)
})

it('keeps the Submissions when the backup delete fails, so a retry finishes', async () => {
  const { store, calls } = fakeStore('backups')
  await expect(handleDeleteSightings(request({}), store, NOW)).rejects.toThrow(
    'backups down',
  )
  expect(calls.map(({ step }) => step)).toEqual(['backups'])
})

it.each([
  ['signed out', { auth: undefined, data: {} }, 'unauthenticated'],
  ['stale sign-in', request({}, NOW - 3600), 'failed-precondition'],
  [
    'sign-in time missing',
    { auth: { uid: 'u1', token: {} }, data: {} },
    'failed-precondition',
  ],
])(
  'refuses a %s request before deleting anything',
  async (_label, req, code) => {
    const { store, calls } = fakeStore()
    await expect(handleDeleteSightings(req, store, NOW)).rejects.toMatchObject({
      code,
    })
    expect(calls).toEqual([])
  },
)

it('answers a stale sign-in with the message the app reads', async () => {
  const { store } = fakeStore()
  await expect(
    handleDeleteSightings(request({}, NOW - 3600), store, NOW),
  ).rejects.toMatchObject({ message: 'requires-recent-login' })
})
