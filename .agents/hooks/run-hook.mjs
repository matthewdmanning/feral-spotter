// Antigravity lifecycle hook adapter for feral-spotter.
// Translates Antigravity's camelCase PreToolUse / PostToolUse / PreInvocation
// JSON payloads and reuses the repo's shared scripts under .claude/scripts/.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SHARED_SCRIPTS = join(REPO_ROOT, '.claude', 'scripts')

const NATIVE_FILE = /\.(kt|kts|gradle)$/
const GH_WRITE =
  /(?:^|[;&|\n])\s*gh\s+(?:issue|pr)\s+(?:create|comment|close|edit|reopen|delete|label|lock|unlock|transfer|pin|unpin|review|merge|ready)\b/
const PYTHON_TEXT_WRITE = /\.write_text\(|\bopen\([^)]*["'][wa]\+?["']/
const GIT_MERGE_MAIN = /\bgit\s+merge\s+(?:origin\/)?main(?:\s|$|;|\|)/
const ENV_FILE_REF =
  /(?:^|[\s"'/\\=:,;(\[])\.env(?!\.example(?=$|[\s"'/\\=:,;)\]]))(?:$|[.\w*?/-]*)/i

function readPayload() {
  const raw = readFileSync(0, 'utf8').trim()
  return raw ? JSON.parse(raw) : {}
}

function emit(obj) {
  process.stdout.write(JSON.stringify(obj))
}

function safeId(value) {
  return String(value || 'unknown').replace(/[^\w-]/g, '')
}

function scratchDir(input) {
  const dir = input.artifactDirectoryPath
    ? join(input.artifactDirectoryPath, 'scratch')
    : tmpdir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function commandOf(input) {
  return String(input.toolCall?.args?.CommandLine ?? '')
}

function pathOf(input) {
  return String(input.toolCall?.args?.Path ?? '')
}

function runSharedScript(scriptName, payload, { timeout = 30000 } = {}) {
  const scriptPath = join(SHARED_SCRIPTS, scriptName)
  return execFileSync(process.execPath, [scriptPath], {
    input: JSON.stringify(payload),
    cwd: payload.cwd || REPO_ROOT,
    env: { ...process.env, CLAUDE_PROJECT_DIR: REPO_ROOT },
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout,
  }).trim()
}

function handleCrlfGuard(input) {
  const cmd = commandOf(input)
  if (/python/i.test(cmd) && PYTHON_TEXT_WRITE.test(cmd)) {
    return {
      decision: 'deny',
      reason:
        'Blocked: Python text-mode writes rewrite CRLF line endings and turn a small edit into a whole-file diff. Edit files with edit_file. If a script is unavoidable, use read_bytes/write_bytes and keep the original line endings.',
    }
  }
  return {}
}

function handleGitMergeMainGuard(input) {
  const cmd = commandOf(input)
  if (GIT_MERGE_MAIN.test(cmd)) {
    return {
      decision: 'deny',
      reason:
        'Blocked: merging main into a feature branch creates unwanted merge commits. Use git rebase main instead, or let the PR merge handle it.',
    }
  }
  return {}
}

function handleGhDocsReminder(input) {
  const cmd = commandOf(input)
  if (!GH_WRITE.test(cmd)) return {}
  const marker = join(
    scratchDir(input),
    `agy-gh-docs-${safeId(input.conversationId)}`,
  )
  if (existsSync(marker)) return {}
  writeFileSync(marker, '')
  return {
    decision: 'deny',
    reason:
      'Before your first gh issue/pr write this session, read docs/agents/issue-tracker.md, docs/agents/triage-labels.md, and docs/agents/gh-conventions.md, then retry this command. (This reminder fires once per conversation.)',
  }
}

function handleFirestoreMcpGuard(input) {
  const toolName = String(input.toolCall?.name ?? '')
  if (!/firestore_/i.test(toolName)) return {}
  if (/firestore_(?:get|list|query)_/i.test(toolName)) return {}
  return {
    decision: 'deny',
    reason:
      'Blocked: Firestore MCP writes and deletes are denied. Reads are allowed. Test writes against the emulator.',
  }
}

function handleEnvReadGuard(input) {
  const toolName = String(input.toolCall?.name ?? '')
  const target = toolName === 'read_file' ? pathOf(input) : commandOf(input)
  if (!ENV_FILE_REF.test(target)) return {}
  return {
    decision: 'deny',
    reason:
      'Blocked: reading .env* files is disabled (except .env.example). Use .env.example for variable names and ask the user if an environment value needs checking.',
  }
}

function handleMergeCiGuard(input) {
  const toolName = String(input.toolCall?.name ?? '')
  const args = input.toolCall?.args ?? {}
  const mappedName = toolName === 'run_command' ? 'Bash' : toolName
  const mappedInput =
    toolName === 'run_command' ? { command: commandOf(input) } : args
  try {
    const out = runSharedScript(
      'merge-ci-guard.mjs',
      { tool_name: mappedName, tool_input: mappedInput, cwd: input.cwd },
      { timeout: 55000 },
    )
    if (!out) return {}
    const parsed = JSON.parse(out)
    const hookOut = parsed.hookSpecificOutput
    if (hookOut?.permissionDecision === 'deny') {
      return {
        decision: 'deny',
        reason:
          hookOut.permissionDecisionReason || 'Merge blocked by CI guard.',
      }
    }
    return {}
  } catch (err) {
    const msg = String(err?.message ?? err).split('\n')[0]
    return {
      decision: 'deny',
      reason: `Merge blocked: could not confirm CI is green (${msg}). Check CI on the PR head, then retry.`,
    }
  }
}

function handlePrettierOnEdit(input) {
  const filePath = pathOf(input)
  if (!filePath) return {}
  try {
    runSharedScript(
      'prettier-hook.mjs',
      { tool_input: { file_path: filePath }, cwd: REPO_ROOT },
      { timeout: 25000 },
    )
  } catch {
    // Fail open so formatting errors do not disrupt editing.
  }
  return {}
}

function handleKotlinPostEdit(input) {
  const filePath = pathOf(input)
  if (!NATIVE_FILE.test(filePath)) return {}
  try {
    const out = runSharedScript('kotlin-compile-reminder.mjs', {
      tool_input: { file_path: filePath },
      session_id: input.conversationId,
      cwd: REPO_ROOT,
    })
    if (!out) return {}
    const parsed = JSON.parse(out)
    const text = parsed.hookSpecificOutput?.additionalContext
    if (text) {
      const pending = join(
        scratchDir(input),
        `agy-kotlin-reminder-pending-${safeId(input.conversationId)}.txt`,
      )
      writeFileSync(pending, text, 'utf8')
    }
  } catch {
    // Fail open.
  }
  return {}
}

function handleKotlinPreInvocation(input) {
  const dir = input.artifactDirectoryPath
    ? join(input.artifactDirectoryPath, 'scratch')
    : tmpdir()
  const pending = join(
    dir,
    `agy-kotlin-reminder-pending-${safeId(input.conversationId)}.txt`,
  )
  if (!existsSync(pending)) return {}
  try {
    const text = readFileSync(pending, 'utf8').trim()
    unlinkSync(pending)
    if (!text) return {}
    return {
      injectSteps: [{ systemMessage: { systemMessage: text } }],
    }
  } catch {
    return {}
  }
}

const HANDLERS = {
  'crlf-guard': handleCrlfGuard,
  'git-merge-main-guard': handleGitMergeMainGuard,
  'gh-docs-reminder': handleGhDocsReminder,
  'firestore-mcp-guard': handleFirestoreMcpGuard,
  'env-read-guard': handleEnvReadGuard,
  'merge-ci-guard': handleMergeCiGuard,
  'prettier-on-edit': handlePrettierOnEdit,
  'kotlin-post-edit': handleKotlinPostEdit,
  'kotlin-pre-invocation': handleKotlinPreInvocation,
}

const name = process.argv[2]
const handler = HANDLERS[name]
if (!handler) {
  emit({})
  process.exit(0)
}

try {
  const input = readPayload()
  emit(handler(input))
} catch (err) {
  if (name === 'merge-ci-guard') {
    const msg = String(err?.message ?? err).split('\n')[0]
    emit({
      decision: 'deny',
      reason: `Merge blocked: hook error (${msg}). Check CI on the PR head, then retry.`,
    })
  } else {
    emit({})
  }
}
