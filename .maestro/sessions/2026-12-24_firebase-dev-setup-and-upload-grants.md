# Session: Firebase dev setup and upload grants in Firestore

Date: 2026-12-24

Git state: commit `6a808e3e`, branch `issue-619-upload-grants-firestore` (stacked on `issue-582-586-test-drive-punchlist`, PR #591). Project IDs, service account IDs, emails and keys are omitted; this file is public.

## Commands Run

- Audit → Compared live dev and production Firebase with the repo (Functions, rules, TTL, buckets, Cloud Run invoker, secrets, APIs). Dev rules match the repo; production has only `admitPhotoUpload` deployed.
- Dev Auth upgrade → Verified Identity Platform pricing ($0 under 50,000 MAU), then upgraded dev through `identityPlatform:initializeAuth`.
- Tester allowlist → Added `TESTER_ALLOWLIST_EMAILS` to the git-ignored dev params file. Held the `gateTesterAllowlist` deploy.
- Log analysis → 60 days of `admitPhotoUpload` logs: zero 429s in both projects; dev 401s came from the Cloud Run IAM gate until Dec 23; production 403s were unverified emails (#561).
- PostHog MCP → Added at local (project-only) scope with OAuth; needs `/mcp` login.
- `/handoff` → Wrote a handoff to the OS temp folder.
- Grants redesign → Opened #619; implemented; ran all suites; committed; opened PR #620.
- `/recap` → Read the 2026-12-23 session.

## Decisions

- Upload grants move from the `uploadGrants` Auth claim to Firestore `uploadGrants/{uid}`, read by `storage.rules` via `firestore.get()`. Reason: the 1,000-byte claim limit held open Submissions at 3 (10 grants = 2,478 bytes), and Firebase advises against non-access data in claims.
- Open-Submission limit 10 (server), 9 (app queue). The app drops the ID-token refresh after admission.
- Erasure deletes the grant document so writes stop at once.
- Storage rules read only `(default)`: dev gets a `(default)` database and drops its `FIRESTORE_DATABASE_ID` override, matching production.
- Do not deploy `gateTesterAllowlist` yet: the owner's dev account is already email-verified, and a failing blocking function blocks every dev sign-in.
- Keep the 7-day sweep of never-sent drafts. The `exports/` lifecycle rule deletes only Download My Data copies.
- Stack #619 on #591, not main, because #591 holds the upload queue it changes.

## Files Changed

- `functions/src/uploads/adapters.ts` — `publishUploadGrants` writes/deletes the Firestore document; `retireUploadIdentity` deletes it.
- `functions/src/uploads/admission.ts`, `functions/src/submissionLayout.ts` — `UPLOAD_GRANTS_COLLECTION`, `MAX_GRANTED_SUBMISSIONS = 10`, doc comments.
- `storage.rules`, `firestore.rules` — grant read from Firestore; server-only note.
- `src/features/draft-submission/lib/upload/uploadAdmission.ts`, `src/shared/config/constants.ts` — no token refresh; `MAX_QUEUED_UPLOAD_GRANTS = 9`.
- Tests: `__tests__/rules/{storage,submissionLayout.contract,organizationsFirestore}.test.ts`, `functions/src/uploads/__tests__/{adaptersConcurrency,admission}.test.ts`, `functions/src/uploads/emulator-tests/admission.test.ts`, `firebaseUpload.behavior.test.ts`, `submittedQueue.test.ts`.
- Docs: ADR-0005 amendment 2026-12-24, ADR-0013, `docs/agents/backend.md`, `docs/implementations/2026-08-14-264-connect-submit-to-storage.md`.
- Git-ignored `functions/.env.feral-spotter-dev` — added the tester allowlist; removed `FIRESTORE_DATABASE_ID`.

Verification: app Jest 1085/1085, functions Jest 199/199, rules 35/35, functions emulator 71/71, typecheck, lint, format. Not run: deploy, live dev rules, device drive.

## Open Issues

- Dev deploy not done: Firestore rules and indexes, bucket lifecycle, the missing Functions, and Storage rules. The user did the signing role and the `(default)` database.
- New app build needs the new server first: the new app with the old server cannot upload.
- Dev data in the old named database (consent records, organization seed) does not carry over to `(default)`.
- `EMAIL_LIST_ID` empty; Places quotas and budget alert unset.
- Production: two unused secrets to review; tracked in #546, #538, #423, #612.
- No release APK exists; only a Dec 23 debug APK.
- Unverified: whether new callables also fail "set invoker" under the org policy.

## Next Steps

1. Run `npx firebase deploy --only firestore --project dev` and the `gcloud storage buckets update … --lifecycle-file=storage.lifecycle.json` step.
2. Deploy the listed Functions (including `admitPhotoUpload`, excluding `gateTesterAllowlist`), then `npx firebase deploy --only storage --project dev` back to back; accept the cross-service role prompt.
3. If "set invoker" fails, run `--no-invoker-iam-check` on the new services; check with `npx firebase functions:list --project dev`.
4. Build the release APK for the Pixel 7 (`npm run android -- --variant release --no-bundler`) and drive more than 3 Sightings with photos inside 30 minutes.
5. Review and merge PR #620 into #591's branch.
6. Log in to PostHog with `/mcp` and check `upload_refusal = too_many_open_submissions`.
