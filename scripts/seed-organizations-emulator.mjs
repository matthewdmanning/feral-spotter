#!/usr/bin/env node
/**
 * Seeds the local Firebase emulators with an Organizations scenario, so a
 * development build can call the real organizationsApi in the Functions
 * emulator. Clears the Firestore and Auth emulators first.
 *
 * Usage: npm run organizations:seed -- [SCENARIO | path/to/seed.json]
 * SCENARIO names a file in functions/src/organizations/emulator-seed/scenarios/.
 * Start the emulators first with `npm run emulators`.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const root = new URL('../', import.meta.url)
const functionsRequire = createRequire(new URL('functions/package.json', root))
const firebaseJson = JSON.parse(readFileSync(new URL('firebase.json', root)))

const [argument = 'default', ...extra] = process.argv.slice(2)
if (extra.length)
  throw new Error('Usage: npm run organizations:seed -- [SCENARIO | FILE]')

// The app's own project and bucket, as `npm run emulators` starts them.
const servicesUrl = new URL('google-services.json', root)
const services = existsSync(servicesUrl)
  ? JSON.parse(readFileSync(servicesUrl, 'utf8')).project_info
  : {}
const projectId = process.env.GCLOUD_PROJECT ?? services.project_id
// The bucket the Functions emulator reads: a demo- project's is
// PROJECT.appspot.com; a real project's is its default bucket.
const storageBucket =
  process.env.GCS_BUCKET_NAME ??
  (projectId?.startsWith('demo-')
    ? `${projectId}.appspot.com`
    : services.storage_bucket)
if (!projectId)
  throw new Error('Set GCLOUD_PROJECT or add google-services.json')

/** Emulator hosts only: a seed must never reach a live project. */
function loopback(name, port) {
  const host = process.env[name] ?? `127.0.0.1:${port}`
  const { hostname } = new URL(`http://${host}`)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname))
    throw new Error(`${name} must point to a local emulator`)
  process.env[name] = host
  return host
}
const { emulators } = firebaseJson
const firestore = loopback('FIRESTORE_EMULATOR_HOST', emulators.firestore.port)
const auth = loopback('FIREBASE_AUTH_EMULATOR_HOST', emulators.auth.port)
const storage = loopback(
  'FIREBASE_STORAGE_EMULATOR_HOST',
  emulators.storage.port,
)
process.env.STORAGE_EMULATOR_HOST = `http://${storage}`

const build = spawnSync('npm', ['--prefix', 'functions', 'run', 'build'], {
  stdio: 'inherit',
  cwd: root,
  shell: process.platform === 'win32',
})
if (build.status !== 0) process.exit(build.status ?? 1)

const { initializeApp } = functionsRequire('firebase-admin/app')
const { getStorage } = functionsRequire('firebase-admin/storage')
// Required after the build, so the loader matches the current source.
const { loadSeed, seedOrganizations, seedUid } = functionsRequire(
  './lib/organizations/emulator-seed/seed.js',
)
// Load before clearing: a bad name must not wipe the last scenario.
// A relative .json path resolves from the working directory (under
// `npm run`, the repository root).
const seed = loadSeed(argument)

// Emulator-only REST endpoints: wipe the previous scenario.
for (const url of [
  `http://${firestore}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
  `http://${auth}/emulator/v1/projects/${projectId}/accounts`,
]) {
  const response = await fetch(url, { method: 'DELETE' })
  if (!response.ok)
    throw new Error(
      `Clearing ${url} failed (${response.status}). Are the emulators running?`,
    )
}

initializeApp({ projectId, storageBucket })
await getStorage().bucket().deleteFiles({ prefix: 'submissions/seed-' })
await seedOrganizations(seed)

process.stdout.write(
  [
    `Seeded "${argument}" into project ${projectId}. Sign in with:`,
    ...seed.accounts.map(
      (a) => `  ${a.email} / ${a.password}  (uid ${seedUid(a.key)})`,
    ),
    `Organizations API: http://localhost:${emulators.functions.port}/${projectId}/us-central1/organizationsApi`,
    '',
  ].join('\n'),
)
