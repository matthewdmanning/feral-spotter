import {
  federatedProviders,
  signInMethodRecord,
  recordSignInMethods,
  type SignInMethodStore,
} from '../signInMethods'

/**
 * #400's record, at the sign-in: only federated providers are kept (the
 * password is restored by setting one, the phone number is not kept), the
 * SDK's empty strings do not reach Firestore, and a broken store never
 * denies a sign-in.
 */

const info = (providerId: string, extra: Record<string, string> = {}) => ({
  providerId,
  uid: `${providerId}-id`,
  email: '',
  displayName: '',
  ...extra,
})

function fakeStore(fail = false) {
  const recorded: [string, unknown][] = []
  const store: SignInMethodStore = {
    record: async (uid, providers) => {
      if (fail) throw Object.assign(new Error('boom'), { code: 'unavailable' })
      recorded.push([uid, providers])
    },
    read: async () => ({ providers: [] }),
    erase: async () => undefined,
  }
  return { store, recorded }
}

it('keeps federated providers, drops password and phone, and omits empty fields', () => {
  expect(
    federatedProviders([
      info('google.com', { email: 'a@example.test', displayName: 'A' }),
      info('apple.com'),
      info('password', { email: 'a@example.test' }),
      info('phone'),
    ]),
  ).toEqual([
    {
      providerId: 'google.com',
      uid: 'google.com-id',
      email: 'a@example.test',
      displayName: 'A',
    },
    { providerId: 'apple.com', uid: 'apple.com-id' },
  ])
})

it('records an empty set for a password-only account, replacing a stale record', async () => {
  const { store, recorded } = fakeStore()
  await recordSignInMethods(
    { uid: 'u1', providerData: [info('password')] },
    store,
  )
  expect(recorded).toEqual([['u1', { providers: [] }]])
})

it('records nothing without a uid', async () => {
  const { store, recorded } = fakeStore()
  await recordSignInMethods({ providerData: [info('google.com')] }, store)
  await recordSignInMethods(undefined, store)
  expect(recorded).toEqual([])
})

it('swallows a store failure and logs the uid and code, never an address', async () => {
  const log = { error: jest.fn() }
  const { store } = fakeStore(true)
  await expect(
    recordSignInMethods(
      {
        uid: 'u1',
        providerData: [info('google.com', { email: 'a@example.test' })],
      },
      store,
      log,
    ),
  ).resolves.toBeUndefined()
  expect(log.error).toHaveBeenCalledWith(
    '[signin-methods] record failed uid=u1 code=unavailable',
  )
})

it('records the account email beside the providers, and omits it when there is none', () => {
  expect(
    signInMethodRecord({
      email: 'a@example.test',
      providerData: [info('password', { email: 'a@example.test' })],
    }),
  ).toEqual({ email: 'a@example.test', providers: [] })
  expect(signInMethodRecord({ providerData: [info('google.com')] })).toEqual({
    providers: [{ providerId: 'google.com', uid: 'google.com-id' }],
  })
})

it('gives up on a slow write within its budget, so the sign-in is not held past the Auth deadline', async () => {
  // Finding: the write ran inside Firebase Auth's seven-second blocking
  // deadline with no bound, so a slow Firestore could fail the sign-in.
  jest.useFakeTimers()
  try {
    const log = { error: jest.fn() }
    const store: SignInMethodStore = {
      record: () => new Promise(() => undefined), // never settles
      read: async () => ({ providers: [] }),
      erase: async () => undefined,
    }
    const done = recordSignInMethods(
      { uid: 'u1', providerData: [info('google.com')] },
      store,
      log,
      1500,
    )
    await jest.advanceTimersByTimeAsync(1500)
    await expect(done).resolves.toBeUndefined()
    expect(log.error).toHaveBeenCalledWith(
      '[signin-methods] record timed out uid=u1',
    )
  } finally {
    jest.useRealTimers()
  }
})
