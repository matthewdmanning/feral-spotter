import { createPostHogEraser, createStorageSubmissionStore } from '../adapters'

const mockErase = jest.fn().mockResolvedValue(undefined)
jest.mock('../../organizations/store', () => ({
  eraseOrganizationData: (uid: string) => mockErase(uid),
}))
const mockRedact = jest.fn().mockResolvedValue(undefined)
jest.mock('../../organizations/interactions/store', () => ({
  redactErasedAuthor: (uid: string) => mockRedact(uid),
}))
const mockDeleteFiles = jest.fn().mockResolvedValue(undefined)
const mockBucket = jest.fn(() => ({ deleteFiles: mockDeleteFiles }))

jest.mock('firebase-admin/storage', () => ({
  getStorage: () => ({ bucket: mockBucket }),
}))

it('erases Firestore organization data on every retry', async () => {
  const store = createStorageSubmissionStore('uploads')

  await store.deleteUserOrganizationPermissions('u1')
  await store.deleteUserOrganizationPermissions('u1')

  expect(mockErase).toHaveBeenNthCalledWith(1, 'u1')
  expect(mockErase).toHaveBeenNthCalledWith(2, 'u1')
  // LOGIC-6: pin comments and reactions are redacted after writes are blocked.
  expect(mockRedact).toHaveBeenCalledTimes(2)
  expect(mockErase.mock.invocationCallOrder[0]).toBeLessThan(
    mockRedact.mock.invocationCallOrder[0],
  )
  expect(mockBucket).not.toHaveBeenCalled()
  expect(mockDeleteFiles).not.toHaveBeenCalled()
})

/**
 * PostHog answers 202 for a bulk delete even when it could not queue a
 * person: those failures arrive in `deletion_errors`. Treating the 202 as
 * success would tell the user their data is gone and advance the analytics
 * epoch with the old person still alive.
 */
describe('createPostHogEraser', () => {
  const config = {
    host: 'https://ph.test',
    projectId: '7',
    personalApiKey: 'k',
  }
  const answer = (status: number, body: unknown) =>
    jest.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify(body), { status }),
    )

  it('sends the ids with events and recordings, and accepts 202 with no errors', async () => {
    const fetchImpl = answer(202, {
      persons_queued_for_deletion: 2,
      deletion_errors: [],
    })
    await createPostHogEraser(config, fetchImpl).erasePersons(['u1', 'u1~1'])

    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://ph.test/api/projects/7/persons/bulk_delete')
    expect(JSON.parse(String(init?.body))).toEqual({
      distinct_ids: ['u1', 'u1~1'],
      delete_events: true,
      delete_recordings: true,
    })
  })

  it('throws when the 202 body reports deletion_errors', async () => {
    const fetchImpl = answer(202, {
      persons_queued_for_deletion: 0,
      deletion_errors: [{ distinct_id: 'u1', error: 'not found' }],
    })
    await expect(
      createPostHogEraser(config, fetchImpl).erasePersons(['u1']),
    ).rejects.toThrow('deletion errors')
  })

  it('throws on an error status', async () => {
    await expect(
      createPostHogEraser(config, answer(403, {})).erasePersons(['u1']),
    ).rejects.toThrow('403')
  })

  it('splits more than 1000 ids into calls of at most 1000, and stops at the first failure', async () => {
    const ids = Array.from({ length: 2500 }, (_, i) => `u${i}`)
    const fetchImpl = answer(202, { deletion_errors: [] })
    await createPostHogEraser(config, fetchImpl).erasePersons(ids)
    expect(
      fetchImpl.mock.calls.map(
        ([, init]) => JSON.parse(String(init?.body)).distinct_ids.length,
      ),
    ).toEqual([1000, 1000, 500])

    const failing = answer(202, { deletion_errors: ['x'] })
    await expect(
      createPostHogEraser(config, failing).erasePersons(ids),
    ).rejects.toThrow()
    expect(failing).toHaveBeenCalledTimes(1)
  })
})
