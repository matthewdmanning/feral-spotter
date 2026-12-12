import {
  EXPORT_FORMAT_VERSION,
  handleExportUserData,
  type DataExportPorts,
} from '../exportUserData'
import {
  EXPORT_COPY_MIN_REMAINING_MS,
  EXPORT_COPY_TTL_MS,
  type ExportLinkStore,
} from '../exportLinks'

/**
 * Download My Data at the callable (ADR-0011): only a signed-in caller gets
 * a link, the copy behind it is of the token's uid however the request is
 * dressed, repeated taps within the copy's day reuse the copy, and a failed
 * read stores nothing instead of a copy with a hole. The link times
 * themselves are the Firebase store's, checked on the emulators.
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

/** The port's contract in memory: one record per copy, a link per ask. */
function fakeLinks() {
  const stored: { uid: string; body: string; expiresAt: number }[] = []
  const linkTo = (index: number) => ({
    url: `https://links.test/${stored[index].uid}/${index}`,
    expiresAt: new Date(stored[index].expiresAt).toISOString(),
  })
  const links: ExportLinkStore = {
    current: async (uid, now) => {
      const index = stored.findIndex(
        (s) =>
          s.uid === uid &&
          s.expiresAt - now.getTime() >= EXPORT_COPY_MIN_REMAINING_MS,
      )
      return index < 0 ? null : linkTo(index)
    },
    create: async (uid, body, now) => {
      stored.push({ uid, body, expiresAt: now.getTime() + EXPORT_COPY_TTL_MS })
      return linkTo(stored.length - 1)
    },
    deleteAll: async () => undefined,
  }
  return { links, stored }
}

const request = (data: unknown) => ({
  auth: { uid: 'u1', token: { email: 'me@example.test' } },
  data,
})

it('stores a copy of the token uid only, whatever the request names, and links to it', async () => {
  const { ports, asked } = fakePorts()
  const { links, stored } = fakeLinks()
  const link = await handleExportUserData(
    request({ uid: 'someone-else' }),
    ports,
    links,
    NOW,
  )
  expect(asked.sort()).toEqual([
    'account:u1',
    'consent:u1',
    'organizations:u1',
    'submissions:u1',
  ])
  expect(stored).toHaveLength(1)
  expect(stored[0].uid).toBe('u1')
  const copy = JSON.parse(stored[0].body)
  // The person reading the file sees first when it was retrieved.
  expect(Object.keys(copy)[0]).toBe('readme')
  expect(copy.readme[0]).toContain(NOW.toISOString())
  expect(copy).toMatchObject({
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: NOW.toISOString(),
    sightings: [{ submissionId: 's1' }],
  })
  expect(link.url).toBe('https://links.test/u1/0')
})

it('links to the live copy again instead of building another', async () => {
  const { ports, asked } = fakePorts()
  const { links, stored } = fakeLinks()
  const first = await handleExportUserData(request({}), ports, links, NOW)
  asked.length = 0

  const again = await handleExportUserData(
    request({}),
    ports,
    links,
    new Date(NOW.getTime() + 20 * 60 * 60 * 1000),
  )

  expect(again.url).toBe(first.url)
  expect(asked).toEqual([])
  expect(stored).toHaveLength(1)
})

it('builds a new copy once the copy is nearly spent', async () => {
  const { ports } = fakePorts()
  const { links, stored } = fakeLinks()
  await handleExportUserData(request({}), ports, links, NOW)

  const late = new Date(
    NOW.getTime() + EXPORT_COPY_TTL_MS - EXPORT_COPY_MIN_REMAINING_MS + 1,
  )
  const link = await handleExportUserData(request({}), ports, links, late)

  expect(stored).toHaveLength(2)
  expect(link.url).toBe('https://links.test/u1/1')
})

it('refuses a caller with no token', async () => {
  const { ports, asked } = fakePorts()
  const { links, stored } = fakeLinks()
  await expect(
    handleExportUserData({ data: {} }, ports, links, NOW),
  ).rejects.toMatchObject({ code: 'unauthenticated' })
  expect(asked).toEqual([])
  expect(stored).toEqual([])
})

it.each(['account', 'consent', 'submissions', 'organizations'] as const)(
  'a failed %s read stores nothing',
  async (failing) => {
    const { ports } = fakePorts(failing)
    const { links, stored } = fakeLinks()
    await expect(
      handleExportUserData(request({}), ports, links, NOW),
    ).rejects.toThrow(`${failing} down`)
    expect(stored).toEqual([])
  },
)
