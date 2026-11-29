/**
 * The Storage emulator ignores `ifGenerationMatch`, so the emulator lane
 * cannot show the adapters serialize admissions or bind pointers once. This
 * fakes GCS at the Admin SDK boundary with real generations and the 412
 * precondition, then runs the real adapters and handler (#486).
 */
import {
  MAX_PHOTO_BYTES,
  MAX_UPLOAD_BYTES_PER_UID,
  UPLOAD_GRANTS_CLAIM,
  uidIndexPath,
} from '../../submissionLayout'
import {
  createUploadAdmissionPorts,
  deleteLateErasedUpload,
  fenceSubmissions,
  retireUploadIdentity,
} from '../adapters'
import { handleAdmitPhotoUpload, type PersonLedger } from '../admission'

const mockObjects = new Map<string, { generation: number; text: string }>()
const mockSizes = new Map<string, number>()
const mockUsers = new Map<string, { email: string; emailVerified: boolean }>()
const mockClaims = new Map<string, Record<string, unknown>>()
const tick = () => new Promise((resolve) => setImmediate(resolve))
const notFound = () => Object.assign(new Error('not found'), { code: 404 })
/** Runs after a getMetadata resolves: lets a test rewrite the object in between. */
let mockAfterMetadata: ((path: string) => void) | undefined

jest.mock('firebase-admin/storage', () => ({
  getStorage: () => ({
    bucket: () => ({
      file: (path: string, options?: { generation?: number }) => ({
        getMetadata: async () => {
          await tick()
          const value = mockObjects.get(path)
          if (!value) throw notFound()
          const seen = String(value.generation)
          mockAfterMetadata?.(path)
          return [{ generation: seen }]
        },
        download: async () => {
          await tick()
          const value = mockObjects.get(path)
          if (
            !value ||
            (options?.generation !== undefined &&
              options.generation !== value.generation)
          )
            throw notFound()
          return [Buffer.from(value.text)]
        },
        save: async (
          text: string,
          {
            preconditionOpts,
          }: { preconditionOpts: { ifGenerationMatch: number } },
        ) => {
          await tick()
          const generation = mockObjects.get(path)?.generation ?? 0
          if (generation !== preconditionOpts.ifGenerationMatch)
            throw Object.assign(new Error('precondition'), { code: 412 })
          mockObjects.set(path, { generation: generation + 1, text })
        },
        delete: async () => {
          mockObjects.delete(path)
          mockSizes.delete(path)
        },
      }),
      getFiles: async ({ prefix }: { prefix: string }) => [
        [...mockSizes]
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, size]) => ({ name, metadata: { size: String(size) } })),
      ],
    }),
  }),
}))
jest.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: async (uid: string) => ({ uid }),
    getUser: async (uid: string) => ({
      uid,
      ...mockUsers.get(uid),
      customClaims: mockClaims.get(uid),
    }),
    setCustomUserClaims: async (
      uid: string,
      claims: Record<string, unknown>,
    ) => {
      mockClaims.set(uid, claims)
    },
  }),
}))

const EMAIL = 'me@example.com'
const ports = createUploadAdmissionPorts('bucket', () => 'test-key')
const admitAs = (
  uid: string,
  body: unknown,
  email = EMAIL,
  emailVerified = true,
) => {
  mockUsers.set(uid, { email, emailVerified })
  return handleAdmitPhotoUpload({ authorization: `Bearer ${uid}`, body }, ports)
}
const slot = (submissionId: string) => ({ submissionId, slot: 0, raw: false })
const ledgers = (): PersonLedger[] =>
  [...mockObjects]
    .filter(([path]) => path.includes('/persons/'))
    .map(([, { text }]) => JSON.parse(text) as PersonLedger)

beforeEach(() => {
  mockAfterMetadata = undefined
  mockObjects.clear()
  mockSizes.clear()
  mockClaims.clear()
  mockUsers.clear()
})

test('concurrent admissions retry the generation conflict and cannot overspend', async () => {
  mockSizes.set(
    'submissions/uid-1/old/photo-0.jpg',
    MAX_UPLOAD_BYTES_PER_UID - MAX_PHOTO_BYTES,
  )

  const results = await Promise.all([
    admitAs('uid-1', slot('s1')),
    admitAs('uid-1', slot('s2')),
  ])

  expect(results.map((r) => r.status).sort()).toEqual([200, 429])
  const [ledger] = ledgers()
  expect(Object.keys(ledger.grants['uid-1'])).toHaveLength(1)
  expect(
    Object.keys(mockClaims.get('uid-1')![UPLOAD_GRANTS_CLAIM] as object),
  ).toEqual(Object.keys(ledger.grants['uid-1']))
})

test('two sign-in methods with one email share one ledger and one quota', async () => {
  // Concurrent first admissions race to bind the same email pointer.
  const results = await Promise.all([
    admitAs('uid-google', slot('s1')),
    admitAs('uid-password', slot('s2')),
  ])
  expect(results.map((r) => r.status)).toEqual([200, 200])
  expect(ledgers()).toHaveLength(1)
  expect(ledgers()[0].uids.sort()).toEqual(['uid-google', 'uid-password'])

  // One account's stored bytes leave no room for the other.
  mockSizes.set(
    'submissions/uid-google/s1/photo-1.jpg',
    MAX_UPLOAD_BYTES_PER_UID,
  )
  expect((await admitAs('uid-password', slot('s3'))).status).toBe(429)

  // Publishing keeps each uid's other claims.
  mockSizes.clear()
  mockClaims.set('uid-google', { submissionCapReached: true })
  await admitAs('uid-google', slot('s1'))
  expect(mockClaims.get('uid-google')).toMatchObject({
    submissionCapReached: true,
  })
})

test('erasing and recreating the account keeps the lifetime count', async () => {
  const metadata = (submissionId: string) => ({ submissionId, metadata: true })
  expect((await admitAs('uid-old', metadata('s1'))).status).toBe(200)

  await retireUploadIdentity('bucket', 'uid-old', true)
  await retireUploadIdentity('bucket', 'uid-old', true) // a retried erasure

  expect((await admitAs('uid-new', metadata('s2'))).status).toBe(200)
  expect(ledgers()).toEqual([
    expect.objectContaining({
      uids: ['uid-old', 'uid-new'],
      submissions: ['uid-new/s2'],
      retiredSubmissions: 1,
    }),
  ])
})

test('the ledger and its index never hold the email address', async () => {
  await admitAs('uid-1', slot('s1'), 'Me@Example.com')
  expect(mockObjects.size).toBeGreaterThan(0)
  expect(JSON.stringify([...mockObjects]).toLowerCase()).not.toContain(
    'example.com',
  )
})

test('an unverified account cannot bind or spend quota for its claimed email', async () => {
  expect(await admitAs('unverified', slot('s1'), EMAIL, false)).toEqual({
    status: 403,
    body: { error: 'email_verification_required' },
  })
  expect(mockObjects.size).toBe(0)
  expect(mockClaims.size).toBe(0)
  expect((await admitAs('owner', slot('s1'))).status).toBe(200)
  expect(ledgers()[0].uids).toEqual(['owner'])
})

test('erasure fences an admission that already read the ledger', async () => {
  expect((await admitAs('uid-old', slot('s1'))).status).toBe(200)
  const claims = mockClaims.get('uid-old')
  let resume!: () => void
  let loaded!: () => void
  const paused = new Promise<void>((resolve) => {
    loaded = resolve
  })
  const resumeWrite = new Promise<void>((resolve) => {
    resume = resolve
  })
  const incoming = handleAdmitPhotoUpload(
    { authorization: 'Bearer uid-old', body: slot('s2') },
    {
      ...ports,
      writeLedger: async (...args) => {
        loaded()
        await resumeWrite
        return ports.writeLedger(...args)
      },
    },
  )

  await paused
  try {
    await retireUploadIdentity('bucket', 'uid-old', true)
  } finally {
    resume()
  }
  expect(await incoming).toEqual({
    status: 403,
    body: { error: 'account_erasing' },
  })
  expect(mockClaims.get('uid-old')).toEqual(claims)
  expect(Object.keys(ledgers()[0].grants['uid-old'])).toEqual(['s1'])
})

test('erasure of a UID with no pointer blocks a first admission', async () => {
  await retireUploadIdentity('bucket', 'uid-old', true)
  expect((await admitAs('uid-old', slot('s1'))).status).toBe(403)
  expect(ledgers()).toHaveLength(0)
  expect(JSON.parse(mockObjects.get(uidIndexPath('uid-old'))!.text)).toEqual({
    erasing: true,
    deleteSightings: true,
  })
})

test.each([true, false])(
  'preserves reservations and honors deleteSightings=%s for late uploads',
  async (deleteSightings) => {
    expect((await admitAs('uid-old', slot('s1'))).status).toBe(200)
    await retireUploadIdentity('bucket', 'uid-old', deleteSightings)
    mockSizes.set(
      'submissions/uid-new/old/photo-0.jpg',
      MAX_UPLOAD_BYTES_PER_UID - MAX_PHOTO_BYTES,
    )
    expect((await admitAs('uid-new', slot('s2'))).status).toBe(429)

    const latePhoto = 'submissions/uid-old/s1/photo-0.jpg'
    mockSizes.set(latePhoto, 100)
    expect(await deleteLateErasedUpload('bucket', latePhoto, 1)).toBe(
      deleteSightings,
    )
    expect(mockSizes.has(latePhoto)).toBe(!deleteSightings)
    expect((await admitAs('uid-new', slot('s2'))).status).toBe(429)
  },
)

describe('fenceSubmissions (#537)', () => {
  const pointer = (uid: string) =>
    JSON.parse(mockObjects.get(uidIndexPath(uid))!.text) as Record<
      string,
      unknown
    >

  it('unions open grants, lifetime Submissions and stored objects, keeps the other pointer fields, and spares a uid that shares its prefix', async () => {
    // s1: a grant only. s2: a Submission with metadata. Both in the ledger.
    await admitAs('uid-1', slot('s1'))
    await admitAs('uid-1', { submissionId: 's2', metadata: true })
    // A second account of another person, whose id starts like uid-1.
    await admitAs(
      'uid-1x',
      { submissionId: 'other', metadata: true },
      'b@x.com',
    )
    // s3: stored, never admitted through this ledger (written before #486).
    mockSizes.set('submissions/uid-1/s3/photo-0.jpg', 10)
    mockSizes.set('submissions/uid-1x/other/photo-0.jpg', 10)
    const before = pointer('uid-1')

    const ids = await fenceSubmissions('bucket', 'uid-1')

    expect([...ids].sort()).toEqual(['s1', 's2', 's3'])
    expect(pointer('uid-1')).toEqual({
      ...before,
      deletedSubmissions: ids,
    })
    expect(pointer('uid-1x')).not.toHaveProperty('deletedSubmissions')
  })

  it('only grows: a second fence keeps the first one’s IDs', async () => {
    await admitAs('uid-1', slot('s1'))
    await fenceSubmissions('bucket', 'uid-1')
    mockClaims.clear()
    // s1's grant ends and its ledger entry goes; the fence must not.
    mockObjects.delete(
      [...mockObjects.keys()].find((path) => path.includes('/persons/'))!,
    )
    expect(await fenceSubmissions('bucket', 'uid-1')).toEqual(['s1'])
    await admitAs('uid-1', slot('s9'))
    expect((await fenceSubmissions('bucket', 'uid-1')).sort()).toEqual([
      's1',
      's9',
    ])
  })

  it('makes admission refuse a fenced Submission and accept a new one', async () => {
    await admitAs('uid-1', slot('s1'))
    await fenceSubmissions('bucket', 'uid-1')

    expect(await admitAs('uid-1', slot('s1'))).toEqual({
      status: 403,
      body: { error: 'submission_deleted' },
    })
    expect((await admitAs('uid-1', slot('s2'))).status).toBe(200)
    // The first admission of an account with no fence is unaffected.
    expect((await admitAs('uid-2', slot('s1'), 'c@x.com')).status).toBe(200)
  })

  it('does not create a pointer for a uid that was never admitted', async () => {
    mockSizes.set('submissions/uid-1/s3/photo-0.jpg', 10)
    expect(await fenceSubmissions('bucket', 'uid-1')).toEqual(['s3'])
    expect(mockObjects.has(uidIndexPath('uid-1'))).toBe(false)
    // So the account's first admission still binds a person.
    expect((await admitAs('uid-1', slot('s4'))).status).toBe(200)
  })

  it('loses nothing when an erasure writes the pointer at the same time', async () => {
    await admitAs('uid-1', slot('s1'))

    await Promise.all([
      fenceSubmissions('bucket', 'uid-1'),
      retireUploadIdentity('bucket', 'uid-1', false),
    ])

    expect(pointer('uid-1')).toMatchObject({
      erasing: true,
      deleteSightings: false,
      deletedSubmissions: ['s1'],
    })
  })

  it('has the finalize trigger delete a late object of a fenced Submission only', async () => {
    await admitAs('uid-1', slot('s1'))
    await fenceSubmissions('bucket', 'uid-1')
    const fenced = 'submissions/uid-1/s1/metadata.json'
    const fresh = 'submissions/uid-1/s2/metadata.json'
    mockSizes.set(fenced, 10)
    mockSizes.set(fresh, 10)

    expect(await deleteLateErasedUpload('bucket', fenced, 1)).toBe(true)
    expect(await deleteLateErasedUpload('bucket', fresh, 1)).toBe(false)
    expect(mockSizes.has(fenced)).toBe(false)
    expect(mockSizes.has(fresh)).toBe(true)
  })
})

test('the fence keeps an open grant when the ledger is rewritten mid-read', async () => {
  // Finding: a 404 on the versioned download (the generation just seen was
  // replaced) was read as "no ledger", so the fence missed the grant.
  await admitAs('uid-1', slot('s1'))
  let rewrites = 1
  mockAfterMetadata = (path) => {
    if (!path.includes('/persons/') || rewrites-- <= 0) return
    const value = mockObjects.get(path)!
    mockObjects.set(path, { ...value, generation: value.generation + 1 })
  }
  expect(await fenceSubmissions('bucket', 'uid-1')).toEqual(['s1'])
})
