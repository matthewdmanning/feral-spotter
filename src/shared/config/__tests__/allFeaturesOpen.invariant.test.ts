/**
 * EXPO_PUBLIC_ALL_FEATURES opens every feature gate for the online emulator
 * build. Reads the real FEATURE_FLAGS, so a new flag that the switch does
 * not open fails here.
 */

// Gates whose feature needs setup that does not exist yet.
const STAY_CLOSED = new Set([
  'appleSignIn',
  'facebookSignIn',
  'publishedPolicies',
])

function loadFlags(allFeatures: string | undefined) {
  const saved = process.env.EXPO_PUBLIC_ALL_FEATURES
  if (allFeatures === undefined) delete process.env.EXPO_PUBLIC_ALL_FEATURES
  else process.env.EXPO_PUBLIC_ALL_FEATURES = allFeatures
  try {
    let flags: Record<string, boolean> = {}
    jest.isolateModules(() => {
      flags = jest.requireActual<
        typeof import('@/src/shared/config/constants')
      >('@/src/shared/config/constants').FEATURE_FLAGS
    })
    return flags
  } finally {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_ALL_FEATURES
    else process.env.EXPO_PUBLIC_ALL_FEATURES = saved
  }
}

test('the switch opens every gate except those awaiting setup', () => {
  const flags = loadFlags('true')
  const closed = Object.keys(flags).filter((name) => !flags[name])
  expect(closed.sort()).toEqual([...STAY_CLOSED].sort())
})

test('without the switch, email updates stay off', () => {
  const flags = loadFlags(undefined)
  expect(flags.allFeaturesOpen).toBe(false)
  expect(flags.emailUpdates).toBe(false)
})
