import {
  handleUnlinkSignInProvider,
  type AccountSignInState,
  type UnlinkPorts,
} from '../unlinkSignInProvider'

/**
 * #400's rules, at the callable: only a caller who signed in moments ago can
 * switch, the provider goes only while the email fallback is on the account
 * and its email is verified, and a retry after a lost answer succeeds. The
 * account state is read from the server, so a stale token cannot lie about it.
 */

const NOW = 1_800_000_000

function fakePorts(
  account: AccountSignInState,
  { failUnlink = false, failRecord = false } = {},
) {
  const unlinked: string[] = []
  const reads: string[] = []
  const recorded: string[] = []
  const ports: UnlinkPorts = {
    readAccount: async (uid) => {
      reads.push(uid)
      return account
    },
    unlinkProvider: async (uid, providerId) => {
      if (failUnlink) throw new Error('auth down')
      unlinked.push(`${uid}:${providerId}`)
    },
    recordSignInMethods: async (uid) => {
      if (failRecord) throw new Error('firestore down')
      recorded.push(uid)
    },
  }
  return { ports, unlinked, reads, recorded }
}

const request = (data: unknown, authTime = NOW - 60) => ({
  auth: { uid: 'u1', token: { email: 'me@x.com', auth_time: authTime } },
  data,
})

const google = { providerId: 'google' }
const withFallback = (providerIds: string[], emailVerified = true) => ({
  providerIds,
  emailVerified,
})

it('unlinks the provider and answers unlinked when the verified email fallback is there', async () => {
  const { ports, unlinked } = fakePorts(
    withFallback(['google.com', 'password']),
  )
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).resolves.toEqual({ unlinked: true })
  expect(unlinked).toEqual(['u1:google.com'])
})

it.each([
  ['google', 'google.com'],
  ['apple', 'apple.com'],
  ['facebook', 'facebook.com'],
])('maps the app id %s to Firebase id %s', async (appId, firebaseId) => {
  const { ports, unlinked } = fakePorts(withFallback([firebaseId, 'password']))
  await handleUnlinkSignInProvider(request({ providerId: appId }), ports, NOW)
  expect(unlinked).toEqual([`u1:${firebaseId}`])
})

it('refuses no-fallback when the account has only the provider, and unlinks nothing', async () => {
  const { ports, unlinked } = fakePorts(withFallback(['google.com']))
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).rejects.toMatchObject({
    code: 'failed-precondition',
    message: 'no-fallback',
  })
  expect(unlinked).toEqual([])
})

it('does not count another provider as the email fallback', async () => {
  const { ports, unlinked } = fakePorts(
    withFallback(['google.com', 'apple.com']),
  )
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).rejects.toMatchObject({ message: 'no-fallback' })
  expect(unlinked).toEqual([])
})

it('refuses an account with no sign-in method at all, so a retry cannot sever the last one', async () => {
  const { ports, unlinked } = fakePorts(withFallback([]))
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).rejects.toMatchObject({ message: 'no-fallback' })
  expect(unlinked).toEqual([])
})

it('refuses email-not-verified while the fallback address is unverified', async () => {
  const { ports, unlinked } = fakePorts(
    withFallback(['google.com', 'password'], false),
  )
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).rejects.toMatchObject({
    code: 'failed-precondition',
    message: 'email-not-verified',
  })
  expect(unlinked).toEqual([])
})

it('answers unlinked without a second unlink when the provider is already gone', async () => {
  const { ports, unlinked } = fakePorts(withFallback(['password']))
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).resolves.toEqual({ unlinked: true })
  expect(unlinked).toEqual([])
})

it('refuses a caller whose sign-in is older than five minutes', async () => {
  const { ports, unlinked, reads } = fakePorts(
    withFallback(['google.com', 'password']),
  )
  await expect(
    handleUnlinkSignInProvider(request(google, NOW - 301), ports, NOW),
  ).rejects.toMatchObject({
    code: 'failed-precondition',
    message: 'requires-recent-login',
  })
  expect(unlinked).toEqual([])
  expect(reads).toEqual([])
})

it('accepts a sign-in exactly five minutes old', async () => {
  const { ports } = fakePorts(withFallback(['google.com', 'password']))
  await expect(
    handleUnlinkSignInProvider(request(google, NOW - 300), ports, NOW),
  ).resolves.toEqual({ unlinked: true })
})

it('refuses a caller with no sign-in', async () => {
  const { ports, reads } = fakePorts(withFallback(['google.com', 'password']))
  await expect(
    handleUnlinkSignInProvider({ data: google }, ports, NOW),
  ).rejects.toMatchObject({ code: 'unauthenticated' })
  expect(reads).toEqual([])
})

it.each([
  ['password'],
  ['google.com'],
  ['phone'],
  ['__proto__'],
  [undefined],
  [7],
])(
  'refuses providerId %p: only google, apple and facebook can be unlinked',
  async (providerId) => {
    const { ports, unlinked } = fakePorts(
      withFallback(['google.com', 'password']),
    )
    await expect(
      handleUnlinkSignInProvider(request({ providerId }), ports, NOW),
    ).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(unlinked).toEqual([])
  },
)

it('refuses a request with no data', async () => {
  const { ports } = fakePorts(withFallback(['google.com', 'password']))
  await expect(
    handleUnlinkSignInProvider(request(null), ports, NOW),
  ).rejects.toMatchObject({ code: 'invalid-argument' })
})

it('acts on the token uid only, whatever the request names', async () => {
  const { ports, unlinked, reads } = fakePorts(
    withFallback(['google.com', 'password']),
  )
  await handleUnlinkSignInProvider(
    request({ providerId: 'google', uid: 'someone-else' }),
    ports,
    NOW,
  )
  expect(reads).toEqual(['u1'])
  expect(unlinked).toEqual(['u1:google.com'])
})

it('lets a failing unlink reach the caller, so the app does not report a switch that did not happen', async () => {
  const { ports } = fakePorts(withFallback(['google.com', 'password']), {
    failUnlink: true,
  })
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).rejects.toThrow('auth down')
})

it('records the sign-in methods once the unlink has happened, not before', async () => {
  const { ports, recorded } = fakePorts(
    withFallback(['google.com', 'password']),
  )
  await handleUnlinkSignInProvider(request(google), ports, NOW)
  expect(recorded).toEqual(['u1'])
})

it('records nothing when the unlink fails or is refused', async () => {
  const failing = fakePorts(withFallback(['google.com', 'password']), {
    failUnlink: true,
  })
  await expect(
    handleUnlinkSignInProvider(request(google), failing.ports, NOW),
  ).rejects.toThrow('auth down')
  const refused = fakePorts(withFallback(['google.com']))
  await expect(
    handleUnlinkSignInProvider(request(google), refused.ports, NOW),
  ).rejects.toMatchObject({ message: 'no-fallback' })
  expect(failing.recorded).toEqual([])
  expect(refused.recorded).toEqual([])
})

it('still answers unlinked when only the record write fails, and records again on the retry', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined)
  const { ports, unlinked } = fakePorts(
    withFallback(['google.com', 'password']),
    { failRecord: true },
  )
  await expect(
    handleUnlinkSignInProvider(request(google), ports, NOW),
  ).resolves.toEqual({ unlinked: true })
  expect(unlinked).toEqual(['u1:google.com'])

  const retry = fakePorts(withFallback(['password']))
  await handleUnlinkSignInProvider(request(google), retry.ports, NOW)
  expect(retry.recorded).toEqual(['u1'])
})
