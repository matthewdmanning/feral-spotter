import {
  EXPORT_FORMAT_VERSION,
  handleExportUserData,
  type DataExportPorts,
} from '../exportUserData'
import {
  EXPORT_LINK_MIN_REMAINING_MS,
  EXPORT_LINK_TTL_MS,
  type ExportLink,
  type ExportLinkStore,
} from '../exportLinks'

/**
 * Download My Data at the callable (ADR-0011): only a signed-in caller gets
 * a link, the copy behind it is of the token's uid however the request is
 * dressed, repeated taps reuse a live link, and a failed read stores
 * nothing instead of a copy with a hole.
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

/** The port's contract in memory: one record per link, honoring expiry. */
function fakeLinks() {
  const stored: { uid: string; body: string; link: ExportLink }[] = []
  const links: ExportLinkStore = {
    current: async (uid, now) =>
      stored.find(
        (s) =>
          s.uid === uid &&
          Date.parse(s.link.expiresAt) - now.getTime() >=
            EXPORT_LINK_MIN_REMAINING_MS,
      )?.link ?? null,
    create: async (uid, body, now) => {
      const link = {
        url: `https://links.test/${uid}/${stored.length}`,
        expiresAt: new Date(now.getTime() + EXPORT_LINK_TTL_MS).toISOString(),
      }
      stored.push({ uid, body, link })
      return link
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
  expect(JSON.parse(stored[0].body)).toMatchObject({
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: NOW.toISOString(),
    sightings: [{ submissionId: 's1' }],
  })
  expect(link).toEqual(stored[0].link)
})

it('hands a live link out again instead of building another copy', async () => {
  const { ports, asked } = fakePorts()
  const { links, stored } = fakeLinks()
  const first = await handleExportUserData(request({}), ports, links, NOW)
  asked.length = 0

  const again = await handleExportUserData(
    request({}),
    ports,
    links,
    new Date(NOW.getTime() + 5 * 60 * 1000),
  )

  expect(again).toEqual(first)
  expect(asked).toEqual([])
  expect(stored).toHaveLength(1)
})

it('builds a new copy once the link is nearly spent', async () => {
  const { ports } = fakePorts()
  const { links, stored } = fakeLinks()
  await handleExportUserData(request({}), ports, links, NOW)

  const late = new Date(
    NOW.getTime() + EXPORT_LINK_TTL_MS - EXPORT_LINK_MIN_REMAINING_MS + 1,
  )
  const link = await handleExportUserData(request({}), ports, links, late)

  expect(stored).toHaveLength(2)
  expect(link).toEqual(stored[1].link)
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
