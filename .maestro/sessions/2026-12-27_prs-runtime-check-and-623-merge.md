# Session: Dependency PRs, Node runtime check and the #623 merge

Date: 2026-12-27

## Commands Run

- /decision-rule (twice) → kept user questions to authority-only choices. Picked merging `main` into the #623 branch over a rebase.
- /capture → this file.

## Decisions

- **Merge `main` into `issue-623-embed-photo-metadata`, do not rebase.** The branch is on origin. A rebase needs a force push. #619 set the merge precedent.
- **Fix record errors in a new PR.** Two fix commits reached `chore-typescript-6-p-limit-6` after #631 merged. They were cherry-picked to `docs-maestro-session-corrections` (#633). No force push.
- **Keep the Functions runtime on Node 22 for now.** Node 22.23.4 meets every Functions dependency floor. firebase-tools 15.37.0 deploys `nodejs24` (GA) and `nodejs26` (beta). Node 22 is deprecated on 2027-04-30. No dependency blocks Node 24.
- **Stop after two identical push failures.** The pre-push hook timed out the same app test twice. It was not retried a third time.

## Verified Facts

- Deployed dev and prod functions are 2nd gen `nodejs22`, with an automatic update policy (`gcloud functions list`).
- Cloud Functions runs Node 22.23.4 ([release notes](https://docs.cloud.google.com/functions/docs/release-notes), 2026-10-24).
- The CommonJS build `require()`s ES-module p-limit 6. That works on Node 22.23.4 (tested with `npx node@22.23.4`).
- posthog-node 6.13.5 (added on the #623 branch) needs Node 22.22.0+. exiftool-vendored needs 22+.
- Firebase docs that list Node 22 as the newest runtime are stale. The firebase-tools runtime table is in `lib/deploy/functions/runtimes/supported/types.js`.

## Files Changed

- PR #629 `chore-remove-pre-pr` — merged.
- PR #630 `chore-firebase-functions-7-4-1` — merged.
- PR #631 `chore-typescript-6-p-limit-6` — rebased on main after #630, lockfile rebuilt, merged. Description now states the verified runtime.
- PR #633 `docs-maestro-session-corrections` — open. Corrects lines 16, 38 and 42 of `2026-12-27_functions-config-deps-and-pre-pr.md`.
- `issue-623-embed-photo-metadata`, not pushed:
  - `76b19eff` — `functions/src/photoMetadata/embedPhotoMetadata.ts`: `readUnlessDeleted` 404 guards, restored from `stash@{0}`.
  - `4e191e77` — merge of `main`. Conflicts resolved in `functions/package.json` (firebase-functions 7.4.1, p-limit 6.2.0, posthog-node kept), `functions/jest.firebase.js` (both comments), `.maestro/decisions.jsonl` (date order) and the lockfile (rebuilt from main's). Functions build and 204 tests pass.

## Open Issues

- **The #623 push is blocked.** The pre-push hook times out `flow.catObservationForm.model.test.tsx` › "both colors save, reopen, and drop when the pattern changes" at 5,000 ms. The file takes about 61 s under the full run. It passes alone (4/4, 30 s). The branch does not touch `screens/cats/`. Unverified: whether it also times out on `main`.
- **Unmerged branches:**
  - `issue-623-embed-photo-metadata` — needs push and a PR. It carries the 64-key Storage metadata cap (`edbb2056`), the same content as `057e4a0d`.
  - `issue-619-upload-grants-firestore` — #620 merged without `057e4a0d` (64-key cap). Delete the branch once #623 merges.
  - `docs-maestro-session-corrections` — PR #633 open.
  - `chore-typescript-6-p-limit-6`, `chore-remove-pre-pr` — merged. Delete after #633 merges.
  - `issue-624-pre-pr-windows` — one commit on the deleted `scripts/pre-pr.mjs`. #624 is moot since #629.
  - `alpha` (2026-07-20) and `dev/camera-parent-ready` (2026-10-02) — old, not reviewed this session.
- **`stash@{0}`** still holds the #623 guards. Drop it once `76b19eff` is pushed.
- Carried from the previous capture: wrong `POSTHOG_PERSONAL_API_KEY` secrets, missing prod `PLACES_API_KEY`, prod deploy far behind, orphaned named dev Firestore database, no test covers the 404 guard paths.

## Next Steps

1. Run the cat observation flow test on `main` under the full related-test load. If it times out there, file a separate test issue.
2. Push `issue-623-embed-photo-metadata` and open its PR with `Closes #623`.
3. Merge #633. Then delete merged branches with the `safe-worktree-cleanup` skill.
4. Close #624 as wontfix, and delete `issue-624-pre-pr-windows`.
5. Review `alpha` and `dev/camera-parent-ready`: merge or delete.
6. Drop `stash@{0}` after step 2.
7. Decide whether to move Functions to Node 24 before 2027-04-30.
