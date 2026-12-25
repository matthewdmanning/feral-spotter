// USE_FIREBASE_EMULATOR is a module-level const baked in at first import, so
// asserting both the on/off branches needs a fresh module per test —
// jest.resetModules() + require() (not `import`, which needs
// --experimental-vm-modules to be dynamic under this project's Jest/Babel
// CJS setup) after each process.env change.
const ORIGINAL_ENV = process.env

// Loading the real analytics chain reinstalls global fetch, dropping the spy.
jest.mock('@/src/shared/analytics/analytics', () => ({
  captureHandledError: jest.fn(),
}))

// A fresh copy of the module under test; call after jest.resetModules().
const loadFirebaseUpload = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- see file-header comment
  require('@/src/features/draft-submission/lib/upload/firebaseUpload')

describe('firebaseUpload emulator wiring', () => {
  beforeEach(() => {
    jest.resetModules()
    process.env = { ...ORIGINAL_ENV }
    delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR
    delete process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST
    delete process.env.EXPO_PUBLIC_UPLOADS_MOCK
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(undefined as unknown as Response)
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterAll(() => {
    process.env = ORIGINAL_ENV
  })

  it('connects to the Storage emulator exactly once, even across multiple calls, when the flag is set', async () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR = 'true'
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = 'test-host'

    const { deleteSubmissionPhoto } = loadFirebaseUpload()
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- see file-header comment
    const { connectStorageEmulator } = require('@react-native-firebase/storage')

    await deleteSubmissionPhoto('submissions/uid1/sub1/photo-0.jpg')
    await deleteSubmissionPhoto('submissions/uid1/sub2/photo-0.jpg')

    expect(connectStorageEmulator).toHaveBeenCalledTimes(1)
    expect(connectStorageEmulator).toHaveBeenCalledWith(
      expect.anything(),
      'test-host',
      9199,
    )
  })

  it('does not connect to the emulator when the flag is unset', async () => {
    const { deleteSubmissionPhoto } = loadFirebaseUpload()
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- see file-header comment
    const { connectStorageEmulator } = require('@react-native-firebase/storage')

    await deleteSubmissionPhoto('submissions/uid1/sub1/photo-0.jpg')

    expect(connectStorageEmulator).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('pings the emulator to confirm it is actually reachable', async () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR = 'true'
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = 'test-host'

    const { deleteSubmissionPhoto } = loadFirebaseUpload()

    await deleteSubmissionPhoto('submissions/uid1/sub1/photo-0.jpg')

    expect(fetch).toHaveBeenCalledWith('http://test-host:9199')
  })

  it('logs a loud, clear error when the emulator is unreachable', async () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR = 'true'
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = 'test-host'
    jest.mocked(fetch).mockRejectedValue(new Error('ECONNREFUSED'))

    const { deleteSubmissionPhoto } = loadFirebaseUpload()

    await deleteSubmissionPhoto('submissions/uid1/sub1/photo-0.jpg')
    // The reachability ping is fire-and-forget — let its rejection settle.
    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('unreachable'),
    )
  })
})
