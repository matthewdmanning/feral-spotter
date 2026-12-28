# Session: branch cleanup and merge plan

Date: 2026-12-28

## Commands Run

- `/recap` → picked up from the slow-flow-test session
- branch inventory → local, remote, worktrees, open PRs, patch-equivalence (`git cherry`, `git range-diff`, `git merge-tree`)
- PR #635 opened for #623, updated with `gh pr update-branch`, merged by the user
- PR #627 updated with `gh pr update-branch`, merged by the user
- PR #628 → main merged locally, `types.ts` conflict resolved, push started
- iOS EAS build request → stopped by the user before anything ran
- `/capture` → this file

## Decisions

- Opened #635 without rebasing. The branch held merge commit `4e191e77` with 4 hand-resolved conflicts; a rebase would redo them and need a force push.
- Use `gh pr update-branch <n>` (server-side merge of main) when a PR is behind. No force push, no local hooks. Use a local merge only when it conflicts.
- `issue-624-pre-pr-windows` is not merged: #629 deleted the only file it changed. #624 closed as fixed by #629.
- `chore-typescript-6-p-limit-6` held nothing new: #631 merged, and its 2 extra commits equal #633's first 2.
- Never raise the old branches again: `dev/camera-parent-ready`, `ccr-e4b4d01d-8qwdnl`, `feat/organization-landing` (on hold), `review/organizations-ui-ux` and `feat-android-live-detector` (won't merge). Saved to memory.
- #628 conflict resolution in `modules/native-identification-camera/src/types.ts`: one `captureSettings` comment. Both platforms now send `exposure_time_us` and `iso`.

## Branches Deleted

- Local and origin: `chore-remove-pre-pr`, `chore-typescript-6-p-limit-6`, `docs-maestro-session-corrections`, `alpha`, `issue-623-embed-photo-metadata`
- Local only: `test-flow-test-timeouts`
- Origin only: `dev/ecstatic-lovelace-3145md`, `issue-619-upload-grants-firestore`

## Files Changed

- `modules/native-identification-camera/src/types.ts` — conflict resolution in merge `be552959` on `dev/wizardly-keller-lnzuen`
- Memory: added `feedback_dont_raise_old_branches.md`; removed the cherry-pick reminder (#623 is on main)

## Open Issues

- The #628 push of `be552959` was running when the session stopped. Unconfirmed.
- `git branch -D` is hook-blocked. The user runs it for `issue-619-upload-grants-firestore` and `issue-624-pre-pr-windows`.
- iOS EAS build not started. Memory says the app uses local builds only, no EAS; the user asked for EAS because free builds expire at year end. Don't retry on fail.
- Checkout is on `dev/wizardly-keller-lnzuen`, not main.
- 57 Dependabot alerts on main (2 critical, 33 high).
- #634 still needs re-scoping to the opt-in slow tests.

## Next Steps

1. Confirm `origin/dev/wizardly-keller-lnzuen` is at `be552959`; push again if not. Wait for CI, then the user merges #628.
2. Run the iOS EAS build of the #628 code if the user still wants it. Read `docs/agents/builds.md` first. One attempt only.
3. Merge #625, then #632; close #574 if #632 replaces it.
4. Run `git branch -D issue-619-upload-grants-firestore issue-624-pre-pr-windows` (user).
5. After #628 merges, switch to main, fast-forward, and delete `dev/wizardly-keller-lnzuen` locally and on origin.
