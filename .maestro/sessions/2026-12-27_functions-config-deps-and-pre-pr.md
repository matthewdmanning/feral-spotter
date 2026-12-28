# Session: Functions config audit, dependency upgrades and pre-pr removal

Date: 2026-12-27

## Commands Run

- /capture → this file. No other Maestro commands ran.

## Decisions

- **The prod Functions param file is `functions/.env.default`.** `default` is the prod alias in `.firebaserc`, so no project id goes in the name. firebase-tools loads `.env.<alias>` only when it sees the alias (`lib/command.js`). Deploy prod with `--project default`, never with the project id. Never add a second `.env.<prod-id>` file.
- **Dev Functions use the dev PostHog project.** `functions/.env.<dev-id>` now sets `POSTHOG_PROJECT_ID` and `POSTHOG_PROJECT_TOKEN` to the dev project. The GitHub `development` env `EXPO_PUBLIC_POSTHOG_KEY` and `POSTHOG_PROJECT_TOKEN` now hold the dev token too.
- **The 404 guards in `embedPhotoMetadata.ts` come back.** The user called it a race: a Submission or photo deleted, or a `metadata.json` overwritten, while a retry is pending. Without the guards, a retry fails for up to 7 days. Each guard cites the Firebase retries doc, the Storage triggers doc and the app's delete paths, per `docs/agents/git.md` rule 11.
- **Each change gets its own branch**, by the user's rule. firebase-functions plus the audit fix, TypeScript 6 plus p-limit 6, the #623 embed work and the pre-pr removal are kept apart.
- **Remove pre-pr.** It can't pass on Windows. Git Bash has no `/etc/os-release` for CI's "Capture runner image" step. WSL bash gets no `GITHUB_OUTPUT`. It also creates worktrees, which the user does not want.
- **Keep the Functions runtime on Node 22.** Correction: Firebase's docs list 22 as the newest, but that page is stale. firebase-tools 15.37.0 deploys `nodejs24` (GA) and `nodejs26` (beta). Node 22 is deprecated on 2027-04-30. The local Node 24 warning only affects local runs.
- **TS 7 and p-limit 7 stay blocked.** ts-jest needs `typescript <7`. TS 6 and p-limit 6 work, tested.

## Files Changed

- `functions/.env.<dev-id>` (git-ignored) — dev PostHog project id and token.
- `functions/.env.default` (git-ignored, new) — prod `POSTHOG_PROJECT_TOKEN`.
- `functions/src/photoMetadata/embedPhotoMetadata.ts` — `readUnlessDeleted` 404 guards on three reads. Uncommitted and stashed (see Open Issues).
- Branch `chore-firebase-functions-7-4-1`, commit `2cefaa36` — `functions/package.json` and lockfile: firebase-functions 7.4.1, plus `npm audit fix` (cross-spawn, websocket-driver, protobufjs, semver). Not pushed.
- Branch `chore-typescript-6-p-limit-6`, commit `42ba02d0`:
  - `functions/package.json` and lockfile: typescript 6.0.3 and p-limit 6.2.0.
  - `functions/tsconfig.json`: `types: ["node", "jest"]`.
  - `functions/jest.firebase.js`: transpiles `p-limit` and `yocto-queue`.

  Build and 199 tests pass. Not pushed.

- Branch `chore-remove-pre-pr` — created from `main`, no edits yet. Checked out.

## Open Issues

- **Both `POSTHOG_PERSONAL_API_KEY` secrets are wrong.** Dev holds a `phc_` project token. Prod holds a pasted `npx …` command. Both get 401 from PostHog, so account and data deletion can't erase PostHog persons.
- **Prod `PLACES_API_KEY` is missing.** A prod deploy of `searchPlaces` will fail without it.
- **Dev deploy is behind.** `gateTesterAllowlist` isn't deployed. `gateTesterAllowlist` needs Identity Platform first. Dev Storage rules lack the 64-key metadata cap.
- **Prod deploy is far behind.** Only `admitPhotoUpload` is deployed, with stale params. Rules date from 2026-08-16. The `production` GitHub env has only the upload URL.
- **The named dev Firestore database looks orphaned.** Functions and the deployed rules use `(default)`, but `firebase.dev.json` still targets the named one.
- **Dev `EMAIL_API_KEY` looks like a Google key**, not an email-provider key. This is unverified. Email sync is off anyway, since `EMAIL_LIST_ID` is empty.
- **Verified later the same day:** Cloud Functions runs Node 22.23.4, with automatic updates. The CommonJS build `require()`s ES-module p-limit 6, which needs 22.12+. That call works on 22.23.4. posthog-node 6.13.5, added on `issue-623-embed-photo-metadata`, needs 22.22.0+, so 22.23.4 meets it.
- **No test covers the 404 guard paths.**
- **`stash@{0}` holds old work.** It has the #623 guards plus the old firebase-functions and audit lock changes made on the #623 branch. A file copy is in the session scratchpad. Restore only `embedPhotoMetadata.ts` from it.

## Next Steps

1. On `chore-remove-pre-pr`, delete:
   - `scripts/pre-pr.mjs`
   - `scripts/pre-pr-shared.mjs`
   - `.claude/scripts/pre-pr-guard.mjs`
   - its `create_pull_request` hook entry in `.claude/settings.json`
   - the `pre-pr` npm script
   - `docs/agents/git.md` rule 8, moving its pre-push quiet-output note into rule 7

   Check `.agents/hooks.json` for a mirrored guard. Leave the dated record `docs/implementations/2026-12-22-pre-pr-gate.md` alone. Commit, then ask about a PR.

2. Push `chore-firebase-functions-7-4-1` and open its PR with `.github/PULL_REQUEST_TEMPLATE.md`. Run `git fetch origin main:main` and rebase first.
3. Ask whether to push `chore-typescript-6-p-limit-6` and open a PR for it.
4. Switch to `issue-623-embed-photo-metadata`. Restore `embedPhotoMetadata.ts` from `stash@{0}`, then run the Functions build and tests.
5. Fix both `POSTHOG_PERSONAL_API_KEY` secrets with real `phx_` keys. Create the prod `PLACES_API_KEY`, limited to Places API (New).
6. Redeploy dev Functions with `--project dev`. Check the log loads `.env, .env.<dev-id>`.
