import {
  EXPORT_FORMAT_VERSION,
  handleExportUserData,
  type DataExportPorts,
} from '../exportUserData'

/**
 * Download My Data at the callable: only a signed-in caller gets a copy, the
 * copy is of the token's uid however the request is dressed, and a failed
 * read fails the whole export instead of returning a copy with a hole.
 */

const NOW = new Date('2026-11-30T12:00:00.000Z')

function fakePorts(failing?: keyof DataExportPorts) {
  const asked: string[] = []
  const read =
    <T>(name: keyof DataExportPorts, value: T) =>
    async (uid: string) => {
      asked.push(`${name}:${uid}`)
      if (failing === name) throw new Error(`${name} down`)
      return value
    }
  const ports: DataExportPorts = {
    account: read('account', {
      uid: 'u1',
      email: 'me@example.test',
      emailVerified: true,
      displayName: 'Me',
      signInMethods: ['password'],
      createdAt: null,
      lastSignInAt: null,
    }),
    consent: read('consent', { current: { revision: 1 }, history: [] }),
    submissions: read('submissions', [
      { submissionId: 's1', metadata: { cats: [] }, photos: [] },
    ]),
    organizations: read('organizations', {
      memberships: [],
      sharingPermissions: [],
      comments: [],
      reactions: [],
    }),
  }
  return { ports, asked }
}

const request = (data: unknown) => ({
  auth: { uid: 'u1', token: { email: 'me@example.test' } },
  data,
})

it('exports the token uid only, whatever the request names', async () => {
  const { ports, asked } = fakePorts()
  const result = await handleExportUserData(
    request({ uid: 'someone-else' }),
    ports,
    NOW,
  )
  expect(asked.sort()).toEqual([
    'account:u1',
    'consent:u1',
    'organizations:u1',
    'submissions:u1',
  ])
  expect(result).toMatchObject({
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: NOW.toISOString(),
    sightings: [{ submissionId: 's1' }],
  })
})

it('refuses a caller with no token', async () => {
  const { ports, asked } = fakePorts()
  await expect(
    handleExportUserData({ data: {} }, ports, NOW),
  ).rejects.toMatchObject({ code: 'unauthenticated' })
  expect(asked).toEqual([])
})

it.each(['account', 'consent', 'submissions', 'organizations'] as const)(
  'a failed %s read fails the export',
  async (failing) => {
    const { ports } = fakePorts(failing)
    await expect(handleExportUserData(request({}), ports, NOW)).rejects.toThrow(
      `${failing} down`,
    )
  },
)
