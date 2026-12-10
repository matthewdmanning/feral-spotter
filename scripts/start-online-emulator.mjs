// Starts Metro for the online emulator build (docs/agents/builds.md). Checks
// the settings first, then opens every feature gate with
// EXPO_PUBLIC_ALL_FEATURES. A debug build reads these values from Metro, not
// from the APK.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const repoRoot = fileURLToPath(new URL('../', import.meta.url))
const run = (args, env = process.env) =>
  spawnSync(process.execPath, args, { stdio: 'inherit', cwd: repoRoot, env })
    .status ?? 1

const checkStatus = run([
  fileURLToPath(new URL('check-online-env.mjs', import.meta.url)),
])
if (checkStatus !== 0) process.exit(checkStatus)

const expoCli = require.resolve('expo/bin/cli')
process.exit(
  run([expoCli, 'start', ...process.argv.slice(2)], {
    ...process.env,
    EXPO_PUBLIC_ALL_FEATURES: 'true',
  }),
)
