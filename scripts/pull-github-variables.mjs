import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const expoRequire = createRequire(require.resolve('expo/package.json'))
const cliRequire = createRequire(expoRequire.resolve('@expo/cli/package.json'))
const { parseEnvFiles } = cliRequire('@expo/env')
const repoRoot = fileURLToPath(new URL('../', import.meta.url))

function encodeVariable({ name, value }) {
  const quote = ["'", '`', '"'].find((candidate) => !value.includes(candidate))
  if (!quote) throw new Error(`Cannot represent ${name} in an Expo env file`)

  // Expo expands variable references even in quoted values.
  const escaped = value.replaceAll('$', () => '\\$')
  return `${name}=${quote}${escaped}${quote}\n`
}

const ENV_LINE = /^\s*(?:export\s+)?([\w.-]+)\s*=/

// GitHub never returns secret values, so a pull cannot restore them. Keep the
// local lines for keys GitHub did not send, such as ANDROID_GEOLOCATOR. The
// last line wins, as in Expo's parser.
function findLocalOnlyLines(path, githubNames) {
  if (!existsSync(path)) return new Map()
  const kept = new Map()
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const name = line.match(ENV_LINE)?.[1]
    if (name && !githubNames.has(name)) kept.set(name, `${line.trim()}\n`)
  }
  return kept
}

function pullVariables(mode, githubEnvironment = mode) {
  if (mode !== 'development' && mode !== 'production') {
    throw new Error(
      'Usage: npm run env:pull -- <development|production> [github-environment]',
    )
  }

  const output = execFileSync(
    'gh',
    ['variable', 'list', '--env', githubEnvironment, '--json', 'name,value'],
    {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  )
  const variables = JSON.parse(output)
  const filename = `.env.${mode}.local`
  const kept = findLocalOnlyLines(
    join(repoRoot, filename),
    new Set(variables.map(({ name }) => name)),
  )
  const contents =
    variables.map(encodeVariable).join('') +
    (kept.size
      ? `# Kept from the local file: not GitHub ${githubEnvironment} variables\n` +
        [...kept.values()].join('')
      : '')
  const stagingDirectory = mkdtempSync(join(repoRoot, '.env-pull-local-'))
  try {
    const stagedFile = join(stagingDirectory, filename)
    writeFileSync(stagedFile, contents, { mode: 0o600 })

    // Use the installed Expo CLI's parser before replacing the current file.
    const { env } = parseEnvFiles([stagedFile], { systemEnv: {} })
    const changed = variables.filter(({ name, value }) => env[name] !== value)
    if (changed.length) {
      throw new Error(
        `Expo cannot read these variables verbatim: ${changed.map(({ name }) => name).join(', ')}`,
      )
    }

    renameSync(stagedFile, join(repoRoot, filename))
  } finally {
    rmSync(stagingDirectory, { recursive: true, force: true })
  }

  console.log(
    `Wrote ${variables.length} variables from ${githubEnvironment} to ${filename}`,
  )
  if (kept.size) {
    console.log(
      `Kept ${kept.size} local-only keys: ${[...kept.keys()].join(', ')}. ` +
        'Delete any that GitHub removed on purpose.',
    )
  }
}

try {
  pullVariables(process.argv[2], process.argv[3])
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
