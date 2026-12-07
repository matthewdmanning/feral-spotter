// PostToolUse hook: format the file that Edit or Write changed.
// --ignore-unknown skips file types that Prettier does not handle.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { tool_input } = JSON.parse(readFileSync(0, 'utf8'))
const filePath = tool_input?.file_path
if (filePath) {
  const prettierBin = join(
    process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
    'node_modules/prettier/bin/prettier.cjs',
  )
  execFileSync(
    process.execPath,
    [
      prettierBin,
      '--write',
      '--ignore-unknown',
      '--no-error-on-unmatched-pattern',
      '--log-level',
      'warn',
      filePath,
    ],
    {
      stdio: 'inherit',
    },
  )
}
