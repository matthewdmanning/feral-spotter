// PreToolUse hook: deny a pull request merge unless CI is green on the PR's
// head commit. It reads every check run and commit status on that SHA. When
// the same check ran more than once, only the latest run counts, so a run
// cancelled by a newer push or rerun does not block a later green one.
//
// Covers:
//   Bash or PowerShell: gh pr merge [<number>|<url>|<branch>] [-R owner/repo]
//   Bash or PowerShell: gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge
//   MCP:  any *merge_pull_request tool with owner, repo and pullNumber
// Auto-merge (pulls/<n>/ccr/auto_merge, gh pr merge --auto) is let through:
// GitHub itself waits for required checks there.
//
// Fails closed: if CI state cannot be read, the merge is denied.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const PASSING = new Set(['success', 'neutral', 'skipped'])

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Merge blocked: ${reason}`,
      },
    }),
  )
  process.exit(0)
}

function run(cmd, args) {
  return execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 20000,
  }).trim()
}

function ghJson(path) {
  return JSON.parse(run('gh', ['api', path]))
}

function originRepo() {
  const url = run('git', ['remote', 'get-url', 'origin'])
  const m = url.match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/)
  if (!m) throw new Error(`cannot read owner/repo from origin ${url}`)
  return { owner: m[1], repo: m[2] }
}

// Split a shell command into words, honouring simple quotes. Enough for the
// flags this hook reads; it is not a full shell parser.
function words(segment) {
  return [...segment.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (m) => m[1] ?? m[2] ?? m[3],
  )
}

// Returns { owner, repo, number?, branch? } for a merge, or null.
function fromBash(command) {
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const w = words(segment)
    const gh = w.indexOf('gh')
    if (gh === -1) continue
    const args = w.slice(gh + 1)

    if (args[0] === 'pr' && args[1] === 'merge') {
      if (args.includes('--auto') || args.includes('--disable-auto')) {
        return null
      }
      let target = null
      let repoFlag = null
      for (let i = 2; i < args.length; i++) {
        const a = args[i]
        if (a === '-R' || a === '--repo') repoFlag = args[++i]
        else if (a.startsWith('--repo=')) repoFlag = a.slice(7)
        else if (
          /^(-t|-b|--subject|--body|--body-file|-F|-A|--author-email|--match-head-commit)$/.test(
            a,
          )
        )
          i++
        else if (!a.startsWith('-') && target === null) target = a
      }
      const url = target?.match(
        /github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/,
      )
      if (url) return { owner: url[1], repo: url[2], number: url[3] }
      const repo = repoFlag
        ? {
            owner: repoFlag.split('/').at(-2),
            repo: repoFlag.split('/').at(-1),
          }
        : originRepo()
      if (target && /^#?\d+$/.test(target))
        return { ...repo, number: target.replace('#', '') }
      return {
        ...repo,
        branch: target ?? run('git', ['branch', '--show-current']),
      }
    }

    if (args[0] === 'api') {
      const isPut = args.some(
        (a, i) =>
          a === '-XPUT' ||
          a === '--method=PUT' ||
          ((a === '-X' || a === '--method') &&
            args[i + 1]?.toUpperCase() === 'PUT'),
      )
      const path = args.find((a) =>
        /(^|\/)repos\/[^/]+\/[^/]+\/pulls\/\d+\/merge$/.test(a),
      )
      if (!isPut || !path) continue
      const [, owner, repo, number] = path.match(
        /repos\/([^/]+)\/([^/]+)\/pulls\/(\d+)\/merge$/,
      )
      const origin =
        owner.startsWith('{') || repo.startsWith('{') ? originRepo() : null
      return {
        owner: owner.startsWith('{') ? origin.owner : owner,
        repo: repo.startsWith('{') ? origin.repo : repo,
        number,
      }
    }
  }
  return null
}

function fromMcp(input) {
  const number = input.pullNumber ?? input.pull_number ?? input.number
  if (!input.owner || !input.repo || number === undefined) {
    throw new Error(
      'the merge tool call does not name owner, repo and PR number',
    )
  }
  return { owner: input.owner, repo: input.repo, number: String(number) }
}

function headSha({ owner, repo, number, branch }) {
  if (number) return ghJson(`repos/${owner}/${repo}/pulls/${number}`).head.sha
  const open = ghJson(
    `repos/${owner}/${repo}/pulls?state=open&head=${owner}:${branch}`,
  )
  if (open.length !== 1)
    throw new Error(`found ${open.length} open PRs for branch ${branch}`)
  return open[0].head.sha
}

function problems({ owner, repo }, sha) {
  const found = []

  // Latest check run per (app, name). page=1 at 100 covers this repo's CI.
  const runs = ghJson(
    `repos/${owner}/${repo}/commits/${sha}/check-runs?per_page=100`,
  ).check_runs
  const latest = new Map()
  for (const r of runs) {
    const key = `${r.app?.slug}/${r.name}`
    if (!latest.has(key) || r.id > latest.get(key).id) latest.set(key, r)
  }
  for (const r of latest.values()) {
    if (r.status !== 'completed') found.push(`${r.name} is ${r.status}`)
    else if (!PASSING.has(r.conclusion))
      found.push(`${r.name} ended ${r.conclusion}`)
  }

  // Legacy commit statuses (already reduced to the latest per context).
  const statuses = ghJson(
    `repos/${owner}/${repo}/commits/${sha}/status`,
  ).statuses
  for (const s of statuses) {
    if (s.state !== 'success') found.push(`${s.context} is ${s.state}`)
  }

  if (latest.size === 0 && statuses.length === 0) {
    found.push('no CI has reported on this commit yet')
  }
  return found
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const target =
    input.tool_name === 'Bash' || input.tool_name === 'PowerShell'
      ? fromBash(input.tool_input?.command ?? '')
      : /merge_pull_request$/.test(input.tool_name ?? '')
        ? fromMcp(input.tool_input ?? {})
        : null
  if (!target) process.exit(0)

  const sha = headSha(target)
  const found = problems(target, sha)
  if (found.length) {
    deny(
      `CI is not green on head ${sha.slice(0, 7)}: ${found.join('; ')}. Wait for every check to pass on this commit, then merge.`,
    )
  }
} catch (err) {
  deny(
    `could not confirm CI is green (${String(err.message ?? err).split('\n')[0]}). Check CI on the PR head, then retry.`,
  )
}
