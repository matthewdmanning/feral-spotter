// PreToolUse hook: deny opening a pull request until `npm run pre-pr` has
// passed for the code the PR would test. It only looks up that record, so it
// is fast and cannot time out. The checks live in scripts/pre-pr.mjs.
//
// Covers `gh pr create`, `gh api repos/<owner>/<repo>/pulls` with fields, from
// the Bash or PowerShell tool, and any MCP *create_pull_request tool. Fails
// closed.
import { existsSync, readFileSync } from 'node:fs'
import { git, mergedTree, passMarker } from '../../scripts/pre-pr-shared.mjs'

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Pull request blocked: ${reason}`,
      },
    }),
  )
  process.exit(0)
}

// Returns { base, head } for a PR creation, or null.
function fromBash(command) {
  const flag = (pattern) => command.match(pattern)?.[1]
  if (/\bgh\s+pr\s+create\b/.test(command)) {
    return {
      base: flag(/(?:--base[=\s]+|\s-B\s+)["']?([^\s"']+)/),
      head: flag(/(?:--head[=\s]+|\s-H\s+)["']?([^\s"']+)/),
    }
  }
  const posts =
    /\bgh\s+api\b[^|;&]*?repos\/[^/\s]+\/[^/\s]+\/pulls(?=["']?(\s|$))/.test(
      command,
    ) && /(\s-[fF]\s|--field|--raw-field|--input)/.test(command)
  if (!posts) return null
  return {
    base: flag(/\bbase=["']?([^\s"']+)/),
    head: flag(/\bhead=["']?([^\s"']+)/),
  }
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const target =
    input.tool_name === 'Bash' || input.tool_name === 'PowerShell'
      ? fromBash(input.tool_input?.command ?? '')
      : /create_pull_request$/.test(input.tool_name ?? '')
        ? (input.tool_input ?? {})
        : null
  if (!target) process.exit(0)

  // A value the shell would expand is unreadable here: use the current branch.
  const literal = (value) =>
    value && !value.includes('$') ? value.split(':').at(-1) : null
  const base = literal(target.base) ?? 'main'
  const tree = mergedTree(base, literal(target.head) ?? 'HEAD')
  if (git('status', '--porcelain') || !existsSync(passMarker(tree))) {
    deny(
      `no passing run for this code against ${base}. Run \`PR_BASE=${base} npm run pre-pr\`, fix what fails, then retry.`,
    )
  }
} catch (err) {
  deny(
    `could not check the pre-pr record (${String(err.message ?? err).split('\n')[0]}).`,
  )
}
