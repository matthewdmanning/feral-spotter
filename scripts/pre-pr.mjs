#!/usr/bin/env node
/**
 * Replays the pull request checks before the PR is opened: `npm run pre-pr`.
 *
 * pre-push checks the working copy, which can pass where CI fails (a global
 * package, a leftover node_modules). This runs CI's own steps instead:
 *
 * - it tests the merge of HEAD into the base, which is what CI checks out;
 * - each job gets a fresh worktree, so only what the job installs is there;
 * - the steps are read from .github/workflows/ci.yml, so they cannot drift.
 *
 * A pass is recorded for that merged tree. .claude/scripts/pre-pr-guard.mjs
 * reads the record before it lets an agent open a pull request.
 *
 * Inside an agent session (CLAUDECODE) only failures are printed, one line
 * each with the path of the full log. A terminal gets everything.
 *
 * Base branch: PR_BASE, default main.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { passMarker, mergedTree, git } from './pre-pr-shared.mjs'

const base = process.env.PR_BASE || 'main'
const cloud = process.env.CLAUDE_CODE_REMOTE === 'true'
// Jobs that cannot run here, with the reason shown in the summary.
const UNAVAILABLE = cloud
  ? { 'rules-test': 'emulator tests do not run in cloud sessions' }
  : {}

if (git('status', '--porcelain')) {
  console.error(
    'pre-pr: commit or stash your changes first. CI only sees commits.',
  )
  process.exit(1)
}
execFileSync('git', ['fetch', '--quiet', 'origin', base], { stdio: 'inherit' })

let tree
try {
  tree = mergedTree(base)
} catch {
  console.error(
    `pre-pr: HEAD conflicts with origin/${base}. Merge it in first.`,
  )
  process.exit(1)
}
// A merge commit without touching any branch, index or hook.
const merge = git(
  'commit-tree',
  tree,
  '-p',
  `origin/${base}`,
  '-p',
  'HEAD',
  '-m',
  'pre-pr merge',
)

// What a runner has: no global module path, no app settings from this shell.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => key !== 'NODE_PATH' && !key.startsWith('EXPO_PUBLIC_'),
  ),
)
env.CI = 'true'

/** CI's `run:` steps for a cold cache, without GitHub-only lines. */
function steps(job) {
  return job.steps
    .filter((step) => step.run && !step['continue-on-error'])
    .filter((step) => !String(step.if ?? '').includes("cache-hit == 'true'"))
    .map((step) => ({
      name: step.name ?? step.run.split('\n')[0],
      // The fetch is done above; --depth=1 would make this clone shallow.
      script: step.run.replace(/^\s*git fetch .*$/gm, ''),
      cwd:
        step['working-directory'] ??
        job.defaults?.run?.['working-directory'] ??
        '.',
      env: Object.fromEntries(
        Object.entries(step.env ?? {}).map(([key, value]) => [
          key,
          String(value).replace(/\$\{\{[^}]*base_ref[^}]*\}\}/g, base),
        ]),
      ),
    }))
}

const root = git('rev-parse', '--show-toplevel')
const { jobs } = parse(
  readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'),
)
const results = []

function runJob(name, jobSteps) {
  const dir = mkdtempSync(join(tmpdir(), `pre-pr-${name}-`))
  git('worktree', 'add', '--quiet', '--detach', dir, merge)
  try {
    for (const step of jobSteps) {
      console.log(`\n=== ${name}: ${step.name}`)
      const { status } = spawnSync(
        'bash',
        ['-eo', 'pipefail', '-c', step.script],
        {
          cwd: join(dir, step.cwd),
          env: { ...env, ...step.env },
          stdio: 'inherit',
        },
      )
      if (status !== 0) return `FAILED at "${step.name}"`
    }
    return 'passed'
  } finally {
    // Only the worktree created above.
    git('worktree', 'remove', '--force', dir)
    rmSync(dir, { recursive: true, force: true })
  }
}

for (const [name, job] of Object.entries(jobs)) {
  results.push([
    name,
    UNAVAILABLE[name]
      ? `skipped: ${UNAVAILABLE[name]}`
      : runJob(name, steps(job)),
  ])
}
const cli = join(root, 'node_modules/@commitlint/cli/cli.js')
const commitlint = spawnSync(
  process.execPath,
  [cli, '--from', `origin/${base}`, '--to', 'HEAD'],
  {
    stdio: 'inherit',
  },
)
results.push(['commitlint', commitlint.status === 0 ? 'passed' : 'FAILED'])

console.log(`\npre-pr: HEAD merged into origin/${base}`)
for (const [name, result] of results) console.log(`  ${name}: ${result}`)
console.log('  not replayed: CodeQL and the Android Gradle workflows')

if (results.some(([, result]) => result.startsWith('FAILED'))) process.exit(1)
const marker = passMarker(tree)
mkdirSync(dirname(marker), { recursive: true })
writeFileSync(
  marker,
  `${new Date().toISOString()} ${fileURLToPath(import.meta.url)}\n`,
)
console.log('pre-pr: passed. A pull request can be opened.')
