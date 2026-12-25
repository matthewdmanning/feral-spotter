# 2026-11-03 — account erasure pipeline (server half of #433)

## What shipped

- `functions/src/erasure/eraseAccount.ts`: `eraseAccount({ uid, email, deleteSightings }, ports)`, ordered email → analytics → organization data → Sightings (only if `deleteSightings`) → Auth user. Ports: `EmailListProvider`, `AnalyticsEraser`, `SubmissionStore`, `AccountStore`.
- `functions/src/erasure/adapters.ts`: PostHog bulk delete by distinct id with events and recordings; Storage delete of the uid's folder (trailing-slash prefix); Auth delete treating "user not found" as done.
- `functions/src/erasure/deleteAccount.ts` + `deleteAccount` callable in `index.ts`: uid and email from the token; refuses without a sign-in in the last 5 minutes. PostHog host, project and key come from deployment parameters (`POSTHOG_HOST`, `POSTHOG_PROJECT_ID`, secret `POSTHOG_PERSONAL_API_KEY`).
- `EmailListProvider.remove()`; EmailOctopus "Delete contact" by MD5 of the lowercase address.

API facts were read from the EmailOctopus v2 and PostHog persons docs via Context7 (their hosts are not reachable from this session).

## Tests

- `functions/src/__tests__/eraseAccount.test.ts`: order for both choices; Auth user kept when an earlier step fails; unauthenticated, missing choice and stale sign-in refused before any step.
- `functions/src/email/__tests__/email.test.ts`: contact id is the MD5; 404 counts as removed.

## Not done

- The app side: deletion guard UI (needs its decision record, #401), re-authentication, the callable call, device cleanup (app cache, consent choices, `posthog.reset()`), keeping the media library untouched.
- Deployment and parameter values.

## Verification

`functions` tsc and jest (32 passed). Nothing deployed or called against a live service.

## Organization data erasure

Firestore account-deletion guards immediately hide organization names and shares and prevent new writes. Cleanup removes memberships, permission snapshots, receipts, and transition data for either Sighting-deletion choice. Optional Sighting deletion follows, and Auth deletion runs last. A failed cleanup leaves Auth available for retry.

See [organization permissions and erasure](2026-11-07-feat-organizations.md#permissions-and-erasure). Integration tests cover deletion guards and retry behavior; adapter tests verify Firestore cleanup on each attempt. No live erasure or deployment was performed.

## 2026-11-25 — extension

**Purpose:** Play requires in-app deletion; #433's app half was missing.
**Change:** Settings → Account → Delete Account runs the deletion guard (decision record `docs/agents/ui-ux/decision-records/account-deletion.md`): warning with "Also delete my Sightings", a second warning when checked, re-authentication (password dialog, or the provider's sheet via `IAuthProvider.reauthenticate`), then the `deleteAccount` callable over HTTPS with a refreshed token. On success the device forgets the account (`wipeDeviceData`: draft, history cache, AsyncStorage, MMKV, account stores, camera cache, `posthog.reset()`), signs out and returns to the intro flow. Media-library photos stay. Hidden while `EXPO_PUBLIC_DELETE_ACCOUNT_URL` is unset. Erasure now also retires consent records ([consent records](2026-11-25-consent-records.md)). `SharingCheckbox` now renders the new shared `CheckboxRow`.
**Tests:** `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx`: both Sighting choices send the right flag and wipe the device; Cancel on the second warning deletes nothing; a server failure keeps the account and data. Mutation: skipping the second warning fails it.
**Unverified:** no device drive; provider re-authentication and `revokeSelfPermissionsOnKill` not exercised; media library untouched only by construction.

## 2026-11-25 — PR review fixes

**Purpose:** Keep deletion tied to the account that opened the confirmation and stop device analytics during erasure.

**Change:** The deletion flow verifies the account after re-authentication and token refresh, then checks it again before wiping the device. The PostHog client pauses before the request, resumes on a failed attempt for the same account, and drops local identity and queued events on success. [Consent record review fixes](2026-11-25-consent-records.md#2026-11-25--pr-review-fixes)

## 2026-11-25 — fix (owner review of 1d1647b)

**Purpose:** A lost server answer or a failed local wipe was reported as an ordinary failure or as completion.
**Change:** `shared/lib/pendingDeletion.ts` (own MMKV instance) records the deletion before the request. A lost answer is reconciled with `IAuthProvider.accountExists`; unknown keeps the marker, keeps analytics off and says so. `wipeDeviceData` reports failure (failed step, or a send holding the draft); "Account deleted" success shows only after a full wipe. `AccountDeletionRuntime` resumes on start, foreground and backoff. The password action names its target; a provider failure never opens the password step; the copy scopes "no further use" to erased data. Tests: `flow.accountDeletion.test.tsx` (lost answer: gone, exists, unknown; failed wipe; busy draft; provider failure).

## 2026-11-28 — extension (tests)

**Purpose:** #433 requires emulator tests before any real deletion; none existed for erasure.
**Change:** `functions/src/erasure/emulator-tests/eraseAccount.emulator.test.ts`, in the emulator lane (`npm run test:organizations:emulator`). Real `eraseAccount`, Storage, Auth and consent adapters on the emulators; email and analytics faked at their interfaces. Two uids, one a prefix of the other. Asserts: `deleteSightings: true` erases only the chosen uid's Sightings; `false` keeps them; both remove the Auth user, email contact and analytics person; a retry after success succeeds. Mutation: a prefix without its trailing slash fails it.
**Verification:** emulator lane 54/54, functions jest 126/126, functions tsc. Live project not checked: no Firebase login or Firebase MCP in the session.
**Still open:** OS permission revoke (`revokeSelfPermissionsOnKill`) needs native code; not done.

## 2026-11-28 — refactor (review of the emulator test)

**Purpose:** A code check found duplicated wiring, helpers and constants in the new test.
**Change:** `createErasurePorts` in `erasure/adapters.ts` wires the Firebase adapters; `deleteAccount` and the emulator test both use it. `functions/src/test-utils/` holds `requireLoopback` (was copied in three emulator tests) and `fakeEmailProvider` (used by both erasure tests); the build and type-aware lint skip it. The test uses `METADATA_FILE_NAME`, `photoFileName` and `getUsers`, and removes its Auth users, Firestore markers and backup files afterwards.
**Verification:** emulator lane 54/54, functions jest 126/126, functions tsc and build, ESLint 0 errors.

## 2026-11-29 — extension (Delete My Data, #537)

**Purpose:** A user could delete their data only by deleting the account. #537 deletes it and keeps the account. Owner rules: delete means delete; data headed to the server is deleted when it lands; analytics is data. Consent stays unchanged: erasure covers data held at the request, not future data (ICO right-to-erasure guidance).
**Change:**

### Server

- `erasure/deleteUserData.ts`, `deleteUserData` `onCall`: signed-in, recent sign-in (`requires-recent-login`), uid from the token, body ignored. Order: fence → backup purge → Submission delete → PostHog erase → epoch advance. Answers `{ deleted: true, analyticsEpoch }`. Retry-safe. Ports reach no account, consent choice, email or organization data.
- Fence (`uploads/adapters.ts` `fenceSubmissions`): union of the uid's open-grant, lifetime-ledger and stored Submission IDs into the uid pointer's `deletedSubmissions`. Admission refuses a fenced ID (403 `submission_deleted`), checked before and after its ledger write. `deleteLateErasedUpload` deletes a fenced ID's object on finalize. Erasure keeps the fence.
- Backups (`backups/submissionBackup.ts`): `purgeSubmissionBackups(bucket, uid, ids)` arrayUnions the IDs into `submissionBackupAccounts/{uidKey}` first, then deletes backup data. `backupStopped` drops a fenced ID before work and in the transaction. Erasure's `erasing` marker still wins.
- Ledger unchanged: lifetime count, live bytes; `onSubmissionDeleted` clears `submissionCapReached`.
- Analytics ids (`erasure/analyticsDistinctId.ts`): PostHog must not reuse a deleted distinct id. Epoch 0 → `uid`; n → `uid~n`. The epoch lives in `consentRecords/{uid}` (not a revision); the consent GET returns `analyticsEpoch`. `deleteUserData` erases ids 0..E, then advances to E+1. `eraseAccount` erases every epoch's id before retiring the records.
- PostHog eraser: `erasePersons(ids)`, 1000 per call; a non-ok answer or non-empty `deletion_errors` throws.

### App

- Settings → Your Data → "Delete My Data", shown with `EXPO_PUBLIC_DELETE_USER_DATA_URL` and a signed-in user. Warning → identity (password, or provider sheet; provider failure never opens the password step) → `deleteUserDataOnServer` (`callDeletionCallable`, shared with #433). A running send blocks it at open and before the request.
- Analytics: `closePostHogClient()` before the request. Success: `forgetPostHogDevice()`, store the new epoch (`noteAnalyticsEpoch`, never lowers), `resumePostHogClient` identifies as `uid~n`. Refusal or cancel: resume under the same id. Lost answer: `unverifyChoices(uid)` keeps analytics shut, then `refreshConsentChoices` reads the epoch and reopens it.
- Identity (`shared/analytics/analyticsId.ts`): the send gate and `syncPostHogIdentity` use `currentAnalyticsId(uid)`. A different id is always reset before identify: `identify` would send the old person's anonymous id as `$anon_distinct_id` (`@posthog/core` source).
- Device: `discardDraft()` (drops its queued uploads) and `deleteSubmissionCachesOf(uid)` (every row of the uid, unstamped rows, current pointer). A failed clear shows the cleanup-pending message.
- Extracted from #433, behavior unchanged: `DeletionIdentityStep.tsx`, `features/auth/lib/reauthErrors.ts`.
- Decision record: `docs/agents/ui-ux/decision-records/user-data-deletion.md`.

**Tests:** functions unit (`deleteUserData`, `analyticsDistinctId`, `adapters`, `admission`, `adaptersConcurrency`, `eraseAccount`, `consentRecords`); emulator (`deleteUserData`, `submissionBackup`, `firestoreConsentDb`, `eraseAccount`): prefix uid survives, late fenced object deleted and not backed up, new Submission kept and backed up, epoch 0→1→2, consent unchanged. App: `flow.userDataDeletion`, `userDataDeletion`, `analyticsId`, `useConsentStore.analyticsEpoch`, `AppProviders.analyticsId`, `posthogClient`, `accountConsent`, `submissionCache.serial`.
**Verification:** root typecheck, jest, ESLint 0 errors; functions tsc, jest; emulator lane. Not run: deployed functions, real PostHog, device.
**Known gaps:** without `CONSENT_RECORDS_URL` (dev), sign-out drops the epoch, so an erased id can be reused. A claim already published for a fenced ID stays valid until it expires; finalize deletes what it uploads.

## 2026-11-29 — fix (PostHog API host, #538)

**Purpose:** The erasers called PostHog's ingestion host (`us.i.posthog.com`). Private, personal-API-key endpoints such as `persons/bulk_delete` are served only on `us.posthog.com` (https://posthog.com/docs/api), so every erase would fail.
**Change:** Functions param renamed `POSTHOG_HOST` → `POSTHOG_API_HOST`, set to `https://us.posthog.com` in `functions/.env`; used by `deleteAccount` and `deleteUserData`. `functions/src/__tests__/params.test.ts` refuses an ingestion host.

## 2026-12-23 — fix (history of other accounts' queued Sightings, PR #614 review)

**Purpose:** Account deletion kept other accounts' upload-queue entries but wiped their history rows, so those Sightings uploaded without ever showing on the Sightings screen.
**Change:** `clearStorageExcept` (`shared/lib/submissionCache.ts`, inside the write chain) removes every AsyncStorage key except the queue, the history rows that remaining queue entries point to, and an index of only those. Rows of the deleted uid never stay. If the queue cannot be read, the rows stamped with another uid are kept and the wipe reports incomplete, so the retry trims them. `wipeDeviceData.queue.test.ts` covers both.
