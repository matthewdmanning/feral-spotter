// Checks the settings for an online emulator build
// (scripts/android-emulator-build.sh online). Expo resolves them the same way
// for prebuild and Metro: shell values first, then the development env files.
// Fails only when a switch moves the app off the live backend. Saved app state
// on the emulator (consent, sign-in) is kept, so unset features are reported,
// not required.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const expoRequire = createRequire(require.resolve('expo/package.json'))
const cliRequire = createRequire(expoRequire.resolve('@expo/cli/package.json'))
const { parseProjectEnv } = cliRequire('@expo/env')
const repoRoot = fileURLToPath(new URL('../', import.meta.url))

// Settings the release workflow passes. Each one turns a feature on.
const FEATURE_SETTINGS = [
  'EXPO_PUBLIC_UPLOAD_ADMISSION_URL',
  'EXPO_PUBLIC_CONSENT_RECORDS_URL',
  'EXPO_PUBLIC_DELETE_ACCOUNT_URL',
  'EXPO_PUBLIC_DELETE_USER_DATA_URL',
  'EXPO_PUBLIC_UNLINK_PROVIDER_URL',
  'EXPO_PUBLIC_PLACE_SEARCH_URL',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
  'POSTHOG_PROJECT_TOKEN',
  'POSTHOG_HOST',
  'ANDROID_GEOLOCATOR',
]

// Switches that move a feature off the live backend.
const LOCAL_SWITCHES = [
  'EXPO_PUBLIC_USE_FIREBASE_EMULATOR',
  'EXPO_PUBLIC_AUTH_MOCK',
  'EXPO_PUBLIC_UPLOADS_MOCK',
]

const { env, files } = parseProjectEnv(repoRoot, {
  mode: 'development',
  silent: true,
  systemEnv: process.env,
})
const value = (name) => process.env[name] ?? env[name]

const unset = FEATURE_SETTINGS.filter((name) => !value(name))
const switchedOn = LOCAL_SWITCHES.filter((name) => value(name) === 'true')
const emulatorUrls = FEATURE_SETTINGS.filter((name) =>
  /\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)[:/]/.test(value(name) ?? ''),
)

console.log(`Env files: ${files.length ? files.join(', ') : 'none'}`)
if (unset.length) {
  console.warn(`Unset, so off in this build: ${unset.join(', ')}`)
}
if (switchedOn.length) {
  console.error(`Turn these off for an online build: ${switchedOn.join(', ')}`)
}
if (emulatorUrls.length) {
  console.error(`These point at an emulator host: ${emulatorUrls.join(', ')}`)
}
if (switchedOn.length || emulatorUrls.length) process.exit(1)
