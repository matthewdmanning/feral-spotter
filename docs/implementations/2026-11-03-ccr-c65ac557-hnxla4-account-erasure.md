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

## 2026-11-29 — extension (Delete My Sightings, #537)

**Purpose:** A user could delete Sightings only by deleting the account. #537 deletes them and keeps the account.
**Change:**

### Server

- `functions/src/erasure/deleteSightings.ts`, `handleDeleteSightings`: signed-in only; uid from the token, body ignored; sign-in older than `RECENT_SIGN_IN_SECONDS` → `requires-recent-login`. Purges backups, then deletes Submissions (prefix ends in `/`), answers `{ deleted: true }`. Its ports (`SightingDeletionPorts`) hold only those two deletes, so account, consent records, email, analytics, organizations and upload identity are unreachable. Idempotent.
- `deleteSightings` `onCall` in `functions/src/index.ts`, via `createSightingDeletionPorts` (`erasure/adapters.ts`). No secrets.
- Backups (`backups/submissionBackup.ts`): `eraseSubmissionBackups`' permanent `erasing` marker would stop backups for a kept account. `purgeSubmissionBackups(bucket, uid, before)` instead merges `purgedBefore` into `submissionBackupAccounts/{uidKey}` and deletes the backup data. `backupStopped` drops an event when the account is erasing, or the object's `timeCreated` is before `purgedBefore` (missing time counts as before). Later Submissions are still backed up. Cutoff is the request second rounded up. Erasure's `set` replaces the marker, so erasure still wins.
- Upload ledger, checked and unchanged: it counts Submissions for life (deleting refunds nothing, #486), measures bytes from live objects, and `onSubmissionDeleted` clears `submissionCapReached`. `retireUploadIdentity` is not called: it fences the account for erasure.

### App

- `callDeletionCallable(url, uid, data, label)` in `workflows/account-deletion/lib/accountDeletion.ts`: the HTTPS callable protocol, shared by `deleteAccountOnServer` and `deleteSightingsOnServer` (`workflows/sighting-deletion/lib/sightingDeletion.ts`). `DELETE_SIGHTINGS_URL` (`EXPO_PUBLIC_DELETE_SIGHTINGS_URL`) in `constants.ts`, `release.yml`, `builds.md`, `backend.md`.
- Settings: "Your Data" card above Account, danger "Delete My Sightings"; shown with the URL set and a signed-in user. `useSightingDeletion` runs warning → identity (password, or provider sheet; provider failure never opens the password step) → server → device clear. A running send (`isDraftBusy`) blocks it at open and before the request.
- Success: `deleteSentSubmissionCaches(uid)` (`shared/lib/submissionCache.ts`) drops Submitted rows of the uid, and unstamped rows; drafts and the current pointer stay. Then query invalidation and "Sightings deleted". A failed device clear is reported, not shown as failure.
- Errors: refusal → "Could not delete Sightings"; recent sign-in → sign in again; lost answer → outcome unconfirmed, list kept.
- Extracted from account deletion, behavior unchanged: `DeletionIdentityStep.tsx` (password and busy dialog), `features/auth/lib/reauthErrors.ts`.
- Decision record: `docs/agents/ui-ux/decision-records/sighting-deletion.md`.

**Tests:**

- `functions/src/erasure/__tests__/deleteSightings.test.ts`: signed-out, stale and missing sign-in refused before any delete; token uid only; backups (with cutoff) before Submissions; failed backup purge stops the Submission delete.
- `functions/src/erasure/emulator-tests/deleteSightings.emulator.test.ts`: two uids, one a prefix of the other; the other's objects, both Auth users and consent records survive; retry succeeds.
- `functions/src/backups/emulator-tests/submissionBackup.test.ts`: purge deletes earlier backups; late or untimed events for them are dropped; a later Submission is backed up; erasure replaces the purge marker.
- `src/workflows/sighting-deletion/lib/__tests__/sightingDeletion.test.ts`: request shape and error mapping.
- `src/features/settings/screens/settings/__tests__/flow.sightingDeletion.test.tsx`: card visibility, cancel, password and provider paths, provider failure, busy, success clears sent rows only, refused, recent sign-in, lost answer, send running.

**Verification:** functions `tsc`, jest (erasure), emulator lane 56/56; root typecheck, jest, ESLint. Not run: deployed function, app against emulator, device.
**Known gap:** no server fence for a send that starts after the request; the client checks only before it.
