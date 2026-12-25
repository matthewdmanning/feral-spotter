---
name: verify-issue-closure
description: Check whether recent GitHub issues are already done, from merged PRs, unmerged branches and git messages. Use to verify, audit or find stale open issues, or issues closed by a PR. Read-only.
---

# Verify issue closure

Report only. Never close, label or comment.

## Inputs

- `days`: default 14. Issues created or updated within it.
- `max`: default 10, newest first.
- `branch_days`: default 14. Unmerged branches with a commit within it.
- Default state is open issues. Use closed issues only if the user asks.

## Steps

1. List issues: `gh issue list --state open --limit <max> --json number,title,body,updatedAt`. Drop any older than `days`.
2. For each issue, find evidence in this order. Stop at the first hit.
   - Merged PRs: `gh pr list --state merged --search "<number>" --json number,title,body`. Match `#<n>` in the PR title or body.
   - Unmerged branches: `git for-each-ref --sort=-committerdate --format='%(refname:short) %(committerdate:short)' refs/heads refs/remotes`. Keep those within `branch_days` and not in `main`. Then run `git log main..<branch> --grep="#<n>"`.
   - Git messages: `git log main --grep="#<n>" --format='%h %s'`. Read the commit body only if the PR scope is unclear.
3. Mark each issue **Done**, **Partly done** or **Not done**. Do not guess. Use "Unclear" if the evidence is thin.

## Verify mode

If the user asks to verify, or to be certain, read the code on `main`. Do not search for strings alone. Check each acceptance criterion against the code, and cite `file:line`. Behavior needs a trace of the code. If the code is on an unmerged branch, say so.

## Output

One table: Issue | Verdict | Evidence | Existing gaps.
