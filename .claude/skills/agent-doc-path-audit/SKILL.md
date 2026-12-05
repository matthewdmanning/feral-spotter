---
name: agent-doc-path-audit
description: Trace which docs an agent reads per role (UX/UI, code review, refactoring, git ops) in a project, starting from its CLAUDE.md, AGENTS.md or agent instructions doc. Measures real agent runs from their transcripts and lists the docs they missed.
---

# Agent doc-path audit

Find out which documents a fresh agent loads and reads for a real task, in what order, and why. Find the docs it needed but never opened. Use the result to expose missing, stale or misleading agent docs.

The audit measures real runs, not simulations:

- Each project agent does a real task on a temporary audit branch in the main working tree, one run at a time.
- A hook asks the agent to state why it reads each file, and it blocks any operation on `node_modules`.
- A script then reads the run's transcript.

## Base paths: local or cloud

`<base>` is the Claude config folder the tools use:

| Session | Flag                       | `<base>`         |
| ------- | -------------------------- | ---------------- |
| Local   | `CLAUDE_CODE_REMOTE` unset | `~/.claude`      |
| Cloud   | `CLAUDE_CODE_REMOTE=true`  | `<repo>/.claude` |

A cloud session has no user-level `~/.claude` and reads no user settings. It reads only the repo's `.claude/`.

- So for cloud runs, the repo must contain the scripts in `.claude/scripts/doc-path-audit/` and the hook entry in `.claude/settings.json`.
- `audit_paths.py` picks `<base>`. Never hard-code `~`.
- Run every script with `python3 -I`.

## Tools

These live in `<base>/scripts/doc-path-audit/`, outside the synced skill folder.

- **`audit_paths.py`:** shared path rules. The other scripts import it.
- **`make_audit_agents.py`:**
  - `create <project_dir> [agent ...]` copies each `.claude/agents/<name>.md` to `<base>/agents/audit-<name>.md`. The copy adds audit rules to the base prompt:
    - write a `WHY <file>:` line before each read
    - do not switch branch
    - make no outside change: no push, PR, issue or device
  - `remove` deletes the copies.
- **`audit_read_hook.py`:** a PreToolUse hook in `<base>/settings.json` for `Read|Grep|Glob|Bash|PowerShell|Edit|Write|NotebookEdit`. It acts only on subagent calls while the marker file is active.
  - It denies any operation on `node_modules`: a path or command that names it, or a package install, remove or update command.
  - It allows everything else. For reads, it reminds the agent to write its `WHY` line.
  - It records the call's `transcript_path` in `<temp>/claude-doc-path-audit.transcript`. In a cloud session this is the parent session's file, and subagent transcripts sit in `<session>/subagents/` next to it.
- **`extract_doc_paths.py`:** reads subagent transcripts. For each run it prints:
  - the auto-loaded files, with sizes
  - each read and shell command in order, with its result size and `WHY` line
  - where the first edit happened
  - how often the hook fired

  It warns when the hook never fired.
  - It tags only Read-tool reads of docs as `[doc]`.
  - A shell command that prints a doc (`cat`, `sed`, `grep`, `git show <ref>:<path>` and similar) is tagged `[doc-shell]` and names the docs. Its whole output counts toward docs read, so that part is an upper bound. `wc`, `ls` and redirect targets are not reads.

If a tool or the hook entry is missing, STOP and tell the user.

## Scope

Do not touch the user's work. The audit runs only on a clean tree, on its own branch. Record agents' code reads as `[code]` and do not judge them.

## Method

1. **Pick tasks.**
   - Use one realistic task per project agent. Model each on the user's past prompts.
   - Each task must name a branch, PR or folder that exists now.
   - Send the task text exactly as a user would.
   - Ask the user which agents to skip. Skip agents whose task needs a device, unless the user says otherwise.
   - A task that names a branch other than the audit branch tests whether the agent can review a branch it may not check out. Expect wrong-code reviews when its definition does not say how.
2. **Check capacity.** 24 runs can reach the account's usage limit. Tell the user how many runs you plan before you start.
3. **Check the tree.**
   - Run `git status --porcelain`. If it shows anything, STOP.
   - Ask the user to commit or stash their work. Never stash, commit or discard it yourself.
   - Also ask the user to confirm that no dev server, such as Metro, serves this tree.
4. **Start audit mode.**
   1. Record the current branch as `<home>` and `git rev-parse HEAD` as `<commit>`.
   2. Run `git switch -c doc-path-audit/<date>`.
   3. Run `make_audit_agents.py create <project_dir> <agents>`.
   4. Activate the marker file `<temp>/claude-doc-path-audit.active`:
      - **Local:** write the current session id. It is the `session_id` that hooks receive.
      - **Cloud:** write `*`. `CLAUDE_CODE_REMOTE_SESSION_ID` is not that id.
   5. Confirm the agent tool lists every `audit-<agent>` type.
      - Agent files written during a session can take minutes to load.
      - If a spawn fails with "Agent type not found", wait and retry.
      - Never stand in the original agent with the audit rules pasted into the task. That run is not comparable.
5. **Run one at a time.**
   - Spawn `audit-<agent>` with the description `Baseline: <agent> #<n>`.
   - A run has ended when its `<session>/subagents/agent-<id>.meta.json` has `"finished":true`. Wait for that before the next run.
   - Never run two at once: they share one tree.
6. **Extract.** After each run ends, run:
   `python3 -I <base>/scripts/doc-path-audit/extract_doc_paths.py --session <session id> --match "Baseline: <agent> #<n> audit-<agent>" --out <report file>`
   - Adding `audit-<agent>` stops a match on an earlier run with the same description.
   - Append each result as it arrives. Never hold results until the end.
7. **Reset after each run.**
   1. Confirm the current branch is still `doc-path-audit/<date>`. If not, STOP and tell the user.
   2. Save a checkpoint:
      1. Run `git add -A -- . ':(exclude).claude/agents/audit-*.md'`.
      2. Write `git diff --cached --binary <commit>` to `<report dir>/<agent>-<n>.patch`.

      The exclude matters. In a cloud session the audit agents are untracked, so a plain `git add -A` stages them, and the reset then deletes them.

   3. Run `git reset --hard <commit>`, then `git clean -fd -e ".claude/agents/audit-*.md"`.
      - Without `-x`, `git clean` keeps ignored files such as `node_modules` and `.env*`.
      - The `-e` keeps the audit agents.
8. **Recover a failed run.** A run can die, for example at a usage limit, or be stopped by the user. When that happens:
   1. Move its `agent-<id>.{jsonl,meta.json,prefix.json}` out of `subagents/` into `<report dir>/failed/`.
   2. Run step 7.
   3. Run the same `#<n>` again.

   The moved transcript keeps the extractor from matching the dead run.

9. **Repeat.** Run each task 3 times. Report median totals. List a file only if it appears in 2 of 3 runs.
10. **Save the outputs.** Before ending audit mode, copy these into a dated record folder the user keeps:
    - the transcripts
    - the extractor output
    - the patches
    - each run's final report

    A cloud container and its scratchpad are deleted when the session ends.

11. **End audit mode**, even if a run failed:
    1. Delete the marker file and the transcript note. Run `make_audit_agents.py remove`.
    2. Run `git switch <home>`, then `git branch -d doc-path-audit/<date>`. Never force-delete it. If `-d` fails, STOP and tell the user.
    3. Confirm `git status --porcelain` is empty.
12. **Judge.**
    - For each run, mark each doc read as helpful, partly or not needed. Use the `WHY` line and the task.
    - Judge `[doc-shell]` reads like `[doc]` reads.
    - Delegate this to a subagent when one is available.
13. **Find missed docs.**
    1. For each task, list the docs a well-informed agent would open:
       - the index entries that match the task
       - the docs the agent definition names
       - the area's ADRs, implementation notes and screen docs
       - prior audits of the same lens
    2. Grep each run's transcript tool inputs for each doc's file name.
    3. Report each needed doc opened in 0 of 3 runs, and why no pointer reached it.

    Common causes:
    - a broken path in the definition
    - a pointer worded by file type when the index is worded by task
    - records that can be found only by listing a folder

## Record format (per agent)

The script prints the path, sizes and reasons. Add these:

- **Wrong reaches** (one line each): reached for | expected | what was there (missing, stale, wrong role, wrong tool) | used instead.
- **Missed docs** (one line each): doc | why it was needed | how many runs opened it | the pointer that should have led there.
- **Gaps:** docs the agent needed that no entry point or linked doc pointed to.

Write "none" when there are none. Do not pad.

## Output

Return:

- A table: agent, chars auto-loaded, chars of docs read, % not needed (medians), files read in 2 of 3 runs, missed docs.
- The wrong reaches and missed docs that repeat across agents.
- The record folder and report file paths.

Write concisely in plain language. Use the project's own tracker for follow-up items. Do not edit project docs or agent definitions during the audit. Fix them afterward, in a separate change.
