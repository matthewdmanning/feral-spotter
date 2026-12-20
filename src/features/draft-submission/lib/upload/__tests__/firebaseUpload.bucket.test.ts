import { RELEASE_BUCKET_NAME } from '@/src/shared/config/submissionLimits'

// The Storage instance is memoized per module load, so each flavor loads a
// fresh copy of firebaseUpload with its own IS_DEV_FLAVOR value.
async function openStorageAs(isDevFlavor: boolean) {
  jest.resetModules()
  jest.doMock('@/src/shared/config/constants', () => ({
    ...jest.requireActual('@/src/shared/config/constants'),
    IS_DEV_FLAVOR: isDevFlavor,
    USE_FIREBASE_EMULATOR: false,
  }))
  const getStorage = jest.fn((..._args: unknown[]) => ({}))
  // Only the calls deleteSubmissionUploads makes on an empty listing.
  jest.doMock('@react-native-firebase/storage', () => ({
    getStorage,
    ref: jest.fn(() => ({})),
    listAll: jest.fn(async () => ({ items: [], prefixes: [] })),
  }))
  const { deleteSubmissionUploads } = jest.requireActual<
    typeof import('@/src/features/draft-submission/lib/upload/firebaseUpload')
  >('@/src/features/draft-submission/lib/upload/firebaseUpload')
  await deleteSubmissionUploads('user-1', 'sub-1')
  return getStorage.mock.calls
}

afterEach(() => {
  jest.dontMock('@/src/shared/config/constants')
  jest.dontMock('@react-native-firebase/storage')
})

describe('Submission upload bucket', () => {
  it('names the release bucket in a release build', async () => {
    const calls = await openStorageAs(false)

    expect(calls).toEqual([[expect.anything(), `gs://${RELEASE_BUCKET_NAME}`]])
  })

  it("uses the dev Firebase project's default bucket in a dev flavor build", async () => {
    const calls = await openStorageAs(true)

    expect(calls).toEqual([[expect.anything()]])
  })
})
