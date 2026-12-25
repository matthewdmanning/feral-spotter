# Pre-PR gate

**Scope:** tooling
**Date:** 2026-12-22
**Branch:** `claude/lint-prettier-pre-push-17979144405814`

## Intent

`pre-push` passed while CI failed, because this machine had a global package.

## What shipped

- `npm run pre-pr` replays `ci.yml` on the merge with the base.
- A `PreToolUse` hook blocks PR creation until that passes.
- Agent sessions see only failed steps, from `pre-pr` and `pre-push`.

## Verification status

See the pull request's testing list.
