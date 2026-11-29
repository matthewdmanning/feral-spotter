import { handleDeleteAccount } from '../erasure/deleteAccount'
import type { ErasurePorts } from '../erasure/eraseAccount'
import { fakeEmailProvider } from '../test-utils/fakeEmailProvider'

/**
 * #433's rules, at the callable: Sightings go if and only if the user chose
 * so at the guard; email and analytics always go; the Auth user goes last,
 * so a failure leaves an account to retry from; the caller can only delete
 * themselves, and only right after signing in.
 */

const NOW = 1_800_000_000

function fakePorts(failAt?: string, epoch = 0) {
  const calls: string[] = []
  const erasedIds: string[][] = []
  const step = (name: string) => async () => {
    calls.push(name)
    if (failAt === name) throw new Error(`${name} down`)
  }
  const ports: ErasurePorts = {
    email: fakeEmailProvider(step('email')),
    analytics: {
      erasePersons: async (ids) => {
        erasedIds.push(ids)
        await step('analytics')()
      },
    },
    submissions: {
      deleteUserSubmissions: step('sightings'),
      deleteUserSubmissionBackups: step('backups'),
      deleteUserOrganizationPermissions: step('permissions'),
      retireUploadIdentity: step('uploadIdentity'),
    },
    signInMethods: { erase: step('signInMethods') },
    consents: {
      retire: step('consents'),
      analyticsEpoch: async () => {
        calls.push('epoch')
        return epoch
      },
    },
    accounts: { deleteUser: step('auth') },
  }
  return { ports, calls, erasedIds }
}

const request = (data: unknown, authTime = NOW - 60) => ({
  auth: { uid: 'u1', token: { email: 'me@x.com', auth_time: authTime } },
  data,
})

it.each([
  [
    true,
    [
      'uploadIdentity',
      'email',
      'epoch',
      'analytics',
      'permissions',
      'backups',
      'sightings',
      'signInMethods',
      'consents',
      'auth',
    ],
  ],
  [
    false,
    [
      'uploadIdentity',
      'email',
      'epoch',
      'analytics',
      'permissions',
      'backups',
      'signInMethods',
      'consents',
      'auth',
    ],
  ],
])('deleteSightings=%s erases in order: %j', async (deleteSightings, order) => {
  const { ports, calls } = fakePorts()
  await handleDeleteAccount(request({ deleteSightings }), ports, NOW)
  expect(calls).toEqual(order)
})

it('erases the analytics person of every epoch, reading the epoch before the consent records go', async () => {
  const { ports, calls, erasedIds } = fakePorts(undefined, 2)
  await handleDeleteAccount(request({ deleteSightings: true }), ports, NOW)
  expect(erasedIds).toEqual([['u1', 'u1~1', 'u1~2']])
  expect(calls.indexOf('epoch')).toBeLessThan(calls.indexOf('consents'))
})

it.each(['analytics', 'permissions', 'backups', 'signInMethods', 'consents'])(
  'keeps the Auth user when %s fails',
  async (failAt) => {
    const { ports, calls } = fakePorts(failAt)
    await expect(
      handleDeleteAccount(request({ deleteSightings: true }), ports, NOW),
    ).rejects.toThrow(`${failAt} down`)
    expect(calls).not.toContain('auth')
  },
)

it.each([
  [
    'signed out',
    { auth: undefined, data: { deleteSightings: true } },
    'unauthenticated',
  ],
  ['no choice', request({}), 'invalid-argument'],
  [
    'stale sign-in',
    request({ deleteSightings: false }, NOW - 3600),
    'failed-precondition',
  ],
])(
  'refuses a %s request before erasing anything',
  async (_label, req, code) => {
    const { ports, calls } = fakePorts()
    await expect(handleDeleteAccount(req, ports, NOW)).rejects.toMatchObject({
      code,
    })
    expect(calls).toEqual([])
  },
)
