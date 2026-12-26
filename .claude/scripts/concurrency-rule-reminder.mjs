// PreToolUse hook: a commit, push or PR always runs. Afterwards, the agent
// gets the docs/agents/git.md rule 11 checklist for the change it just
// published, and fixes or reports what the check finds.
// The settings `if` filters also match commands they cannot parse (pipes,
// loops), so the script checks the command itself.
const input = JSON.parse(
  await new Promise((resolve) => {
    let data = ''
    process.stdin.on('data', (chunk) => (data += chunk))
    process.stdin.on('end', () => resolve(data || '{}'))
  }),
)
const command = input.tool_input?.command ?? ''
const PUBLISH = /\bgit\s+(commit|push)\b|\bgh\s+pr\s+create\b/
if (!PUBLISH.test(command)) process.exit(0)

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext:
        'Rule 11 check (docs/agents/git.md). Review the added lines in non-test files of ' +
        'this change: `git show HEAD` after a commit, or `git diff <base>...HEAD` after a ' +
        'push or PR. Find each concurrency guard or race fix: retry loops, compare-and-swap ' +
        'writes, transactions, idempotency checks, locks, race handling. Each needs a ' +
        'comment citing an official doc URL that says the race happens, or a record path ' +
        'that shows it was observed. Add the missing citations in a follow-up commit, or ' +
        'report the guards that lack evidence to the user.',
    },
  }),
)
