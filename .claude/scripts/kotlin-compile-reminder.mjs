// PostToolUse hook: after the first Kotlin or Gradle edit in a session, remind
// Claude that no JavaScript check reads native code (docs/agents/native-code.md).
// It names the one local check and says what to report when it cannot run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const NATIVE_FILE = /\.(kt|kts|gradle)$/

const input = JSON.parse(readFileSync(0, 'utf8'))
const filePath = input.tool_input?.file_path ?? ''
if (!NATIVE_FILE.test(filePath)) process.exit(0)

// Remind once per session, not after every edit.
const sessionId = String(input.session_id ?? 'unknown').replace(/[^\w-]/g, '')
const marker = join(tmpdir(), `claude-kotlin-reminder-${sessionId}`)
if (existsSync(marker)) process.exit(0)
writeFileSync(marker, '')

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const hasSdk = Boolean(
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  existsSync(join(projectDir, 'android', 'local.properties')),
)

const check = hasSdk
  ? 'Run `npm run test:android-unit` before you report the change as done.'
  : 'No Android SDK is set up here, so it cannot compile. Report the Kotlin as uncompiled and name CI `android-unit` as its first check.'

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: `Native file changed (${filePath}). No lint, typecheck, Jest or prettier step reads Kotlin or Gradle. ${check}`,
    },
  }),
)
