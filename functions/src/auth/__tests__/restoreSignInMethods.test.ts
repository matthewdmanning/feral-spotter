import {
  restoreMissingSignInMethods,
  type AuthAccountSummary,
  type RestorePorts,
} from '../restoreSignInMethods'
import type { LinkedProvider, SignInMethodRecord } from '../signInMethods'

/**
 * #400's repair, at the sweep: an account with no sign-in method gets one
 * back (a random password if it has an email, else its recorded provider),
 * and an account that has any, or is disabled, is never touched. Uses fake
 * ports; the Auth emulator test shows the real Admin calls do it.
 */

const google: LinkedProvider = {
  providerId: 'google.com',
  uid: 'g-1',
  displayName: 'Tess',
}

const account = (
  uid: string,
  overrides: Partial<AuthAccountSummary> = {},
): AuthAccountSummary => ({
  uid,
  email: `${uid}@example.test`,
  disabled: false,
  providerIds: [],
  ...overrides,
})

function fakePorts({
  pages,
  records = {},
  fresh,
  failFor = [],
}: {
  /** The listing, one array per page. */
  pages: AuthAccountSummary[][]
  records?: Record<string, SignInMethodRecord>
  /** What a re-read returns, by uid; defaults to the listed account. */
  fresh?: Record<string, AuthAccountSummary | null>
  failFor?: string[]
}) {
  const writes: string[] = []
  const reads: string[] = []
  const all = pages.flat()
  const ports: RestorePorts = {
    listAccounts: async (token) => {
      const index = token ? Number(token) : 0
      return {
        accounts: pages[index],
        nextPageToken: index + 1 < pages.length ? String(index + 1) : undefined,
      }
    },
    readAccount: async (uid) => {
      reads.push(uid)
      if (fresh && uid in fresh) return fresh[uid]
      return all.find((candidate) => candidate.uid === uid) ?? null
    },
    recorded: async (uid) => records[uid] ?? { providers: [] },
    setUnknownPassword: async (uid, email) => {
      if (failFor.includes(uid)) throw new Error('auth down')
      writes.push(email ? `password:${uid}:${email}` : `password:${uid}`)
    },
    linkProvider: async (uid, provider) => {
      if (failFor.includes(uid)) throw new Error('auth down')
      writes.push(`link:${uid}:${provider.providerId}:${provider.uid}`)
    },
  }
  return { ports, writes, reads }
}

const quietLog = () => ({
  warn: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
})

it('sets a password on a providerless account that has an email', async () => {
  const { ports, writes } = fakePorts({ pages: [[account('a')]] })
  const summary = await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['password:a'])
  expect(summary).toMatchObject({ checked: 1, passwordRestored: 1 })
})

it('prefers the password over a recorded provider when there is an email', async () => {
  const { ports, writes } = fakePorts({
    pages: [[account('a')]],
    records: { a: { providers: [google] } },
  })
  await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['password:a'])
})

it('re-links the recorded provider to a providerless account with no email', async () => {
  const { ports, writes } = fakePorts({
    pages: [[account('a', { email: undefined })]],
    records: {
      a: {
        email: 'a@example.test',
        providers: [google, { providerId: 'apple.com', uid: 'ap-1' }],
      },
    },
  })
  const summary = await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['link:a:google.com:g-1'])
  expect(summary.providerRelinked).toBe(1)
})

it('gives the recorded email a password when the Auth user lost its own and no provider is recorded', async () => {
  // Unlinking the password provider clears the user's email (Auth emulator).
  const { ports, writes } = fakePorts({
    pages: [[account('a', { email: undefined })]],
    records: { a: { email: 'a@example.test', providers: [] } },
  })
  const summary = await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['password:a:a@example.test'])
  expect(summary.passwordRestored).toBe(1)
})

it('logs the uid only, and changes nothing, when there is no email and no record', async () => {
  const log = quietLog()
  const { ports, writes } = fakePorts({
    pages: [[account('a', { email: undefined })]],
  })
  const summary = await restoreMissingSignInMethods(ports, log)
  expect(writes).toEqual([])
  expect(summary.unrecoverable).toBe(1)
  expect(log.warn).toHaveBeenCalledTimes(1)
  expect(log.warn.mock.calls[0][0]).toContain('uid=a')
})

it('never touches an account that has a provider, or one that is disabled', async () => {
  const { ports, writes, reads } = fakePorts({
    pages: [
      [
        account('healthy', { providerIds: ['password'] }),
        account('google', { providerIds: ['google.com'] }),
        account('disabled', { disabled: true }),
      ],
    ],
  })
  const summary = await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual([])
  expect(reads).toEqual([])
  expect(summary).toMatchObject({ checked: 3, passwordRestored: 0 })
})

it('leaves an account alone when it gained a provider since the listing, or is gone', async () => {
  const { ports, writes } = fakePorts({
    pages: [[account('raced'), account('gone')]],
    fresh: {
      raced: account('raced', { providerIds: ['google.com'] }),
      gone: null,
    },
  })
  await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual([])
})

it('reads every page, and repairs accounts on each', async () => {
  const { ports, writes } = fakePorts({
    pages: [
      [account('a'), account('h1', { providerIds: ['password'] })],
      [account('h2', { providerIds: ['google.com'] })],
      [account('b')],
    ],
  })
  const summary = await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['password:a', 'password:b'])
  expect(summary.checked).toBe(4)
})

it('is idempotent: once restored, a second run writes nothing', async () => {
  const accounts = [account('a')]
  const { ports, writes } = fakePorts({ pages: [accounts] })
  await restoreMissingSignInMethods(ports, quietLog())
  accounts[0].providerIds = ['password'] // what the Auth service now reports
  await restoreMissingSignInMethods(ports, quietLog())
  expect(writes).toEqual(['password:a'])
})

it('carries on past an account whose repair fails, counts it, and logs its uid and code only', async () => {
  const log = quietLog()
  const { ports, writes } = fakePorts({
    pages: [[account('bad'), account('good')]],
    failFor: ['bad'],
  })
  const summary = await restoreMissingSignInMethods(ports, log)
  expect(writes).toEqual(['password:good'])
  expect(summary).toMatchObject({ failed: 1, passwordRestored: 1 })
  expect(log.error).toHaveBeenCalledWith(
    '[signin-methods] restore failed uid=bad code=unknown',
  )
})
