# Settings split into Account, Privacy and Data, Preferences

**Scope:** refactor (UI structure)
**Issues/spec:** user request, 2026-11-30. Handoff `docs/scratchpad/2026-11-30-settings-email-management.md` was named but absent from the repo.
**Date:** 2026-11-30
**Branch/PR:** `reorg-settings`

## Scope

**In scope:**

- [x] Settings tab becomes a hub with three page rows.
- [x] Three pushed pages: Account, Privacy and Data, Preferences.
- [x] Every existing card moved unchanged in behavior.

**Out of scope / not addressed:**

- New settings, new copy beyond the three page titles.
- `governs:` paths in `docs/agents/ui-ux/current-state/` and `decision-records/`: edits need user confirmation.

## Intent

**Purpose:** one long Settings scroll mixed everyday preferences with rare account and destructive actions. Grouping by task shortens each page and isolates the danger actions.

## Design decisions and reasoning

### Hub plus pushed pages

- **Decision:** Settings tab keeps its in-screen title. One glass card holds three link rows (icon, label, caret). A brand/version card follows. Each row pushes a root-Stack route with the shared stack header.
- **Reason:** platform convention for grouped settings; matches the Organizations pages' push pattern. One card of rows, not a card per row.
- **Affected journey/state:** Settings tab → page → Back.

### Card placement

| Page             | Cards, in order                                                         |
| ---------------- | ----------------------------------------------------------------------- |
| Account          | Sign-In, Communications, Organizations (flag), Account (Delete Account) |
| Privacy and Data | Data Policy, Sharing + Organization permissions (flag), Your Data       |
| Preferences      | Look and Feel, Photos                                                   |

- **Reason:** Communications manages the account address, so it sits with sign-in. Sharing controls what data leaves the device, so it sits with privacy. Each destructive card stays last on its page.
- **Related decision:** [[agents/ui-ux/decision-records/account-deletion]], [[agents/ui-ux/decision-records/user-data-deletion]]. "Last card in Settings" now means last on its page; "Your Data above Account" no longer applies, since they are on different pages.

### Data Policy link

- **Decision:** card titled "Data Policy"; link label reuses `navigationCopy.agreement` ("Data Usage Agreement"), the title of the screen it opens.
- **Reason:** no duplicated heading/link text, no new copy.

### Shared frame

- **Decision:** `SettingsPage` owns backdrop, keyboard avoidance, scroll and the card column. Variant `inTab` sets top padding: status-bar inset on the hub, `spacing.lg` under a stack header.
- **Reason:** one layout owner for four screens; styles stay in `index.styles.ts`.

## What shipped

- `src/features/settings/screens/settings/index.tsx`: hub.
- `AccountScreen.tsx`, `PrivacyScreen.tsx`, `PreferencesScreen.tsx`, `SettingsPage.tsx` in the same folder. Dialog files unchanged.
- Routes `src/app/settings/{account,privacy,preferences}.tsx`; titles registered in `src/app/_layout.tsx`.
- `navigationCopy.settingsAccount|settingsPrivacy|settingsPreferences` in `src/shared/config/text.ts`.
- Card titles now carry `accessibilityRole="header"`.

## Tests

**Model or flow covered:** Settings tab → page row → route.

| Test file                                                                     | What it verifies                                                |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `__tests__/flow.settingsHub.test.tsx`                                         | Each hub row pushes a route whose file exists under `src/app/`. |
| `__tests__/settingsPages.saveScope.test.tsx`                                  | Renamed; Organizations gate on Account, toggles on Preferences. |
| `__tests__/flow.{accountDeletion,communications,providerSwitch,signInMethod}` | Now render `AccountScreen`.                                     |
| `__tests__/flow.userDataDeletion.test.tsx`                                    | Now renders `PrivacyScreen`.                                    |

**Not tested:** stack header titles (route options; no failure likely beyond a visual check).

## Verification status

**Run and passing:**

- [x] Type checking: `npm run typecheck`
- [x] Unit/model tests: `npx jest` (165 suites, 852 tests)
- [x] Lint: `npx eslint src/features/settings src/app src/shared/config/text.ts`
- [x] Formatting: `npx prettier --check` on changed files

**Unverified:**

- No device or emulator pass. Glass, header spacing, 2.0× text and both themes not observed.

## Follow-ups and known limitations

- [ ] Update `governs:` paths and placement lines in the current-state and decision-record files once confirmed.
- On the Account page, the danger card's "Account" heading repeats the page title.

## Implementation updates

### 2026-11-30 — extension

**Purpose:** user asked for an analytics opt-in/out, a hidden panel for the future privacy and data policies, and a way to download one's data.
**Change:**

- Privacy and Data → Analytics card: Usage Analytics `ToggleRow` → `setAnalyticsAccepted` (queues the consent record; the analytics gate closes at once).
- Policies card (was Data Policy): Data Usage Agreement link + Privacy Policy and Data Policy links, hidden until `FEATURE_FLAGS.publishedPolicies` is on and `EXPO_PUBLIC_PRIVACY_POLICY_URL` / `EXPO_PUBLIC_DATA_POLICY_URL` are set. Opens in the browser.
- Your Data card: Download My Data (secondary) above Delete My Data (danger). Shown when either URL is set.
- Server: `functions/src/export/` — `exportUserData` callable. Copy = Auth profile, consent snapshot + history, each Sighting's `metadata.json` + photo listing (name, type, size; no bytes), organization memberships, sharing permissions, comments, reactions. Any read failing fails the export.
- Client: `features/settings/lib/userDataExport.ts` (callable call), `hooks/useUserDataExport.ts` (folder picker → fetch → `feralspotter-data-YYYY-MM-DD.json`, `-2`, … never overwrites). Uses `expo-file-system`'s `Directory.pickDirectoryAsync`: no new native dependency.
- Env `EXPO_PUBLIC_EXPORT_USER_DATA_URL`, policy URLs: `release.yml`, `builds.md`, `backend.md`.
- `scripts/format-staged.mjs`: `git add -f` re-adds staged files, so a force-added handoff under the ignored `docs/scratchpad/` can commit.

**Tests:**

| Test file                                                                       | What it verifies                                                                            |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `functions/src/export/__tests__/exportUserData.test.ts`                         | Token uid only; no token refused; any failed read fails the export.                         |
| `functions/src/export/emulator-tests/exportUserData.emulator.test.ts`           | Real adapters: trailing-slash prefix, metadata parsed, photo bytes absent, consent history. |
| `src/features/settings/screens/settings/__tests__/flow.userDataExport.test.tsx` | Saves server copy; second download keeps the first; failure and picker cancel save nothing. |
| `settingsPages.saveScope.test.tsx`                                              | Usage Analytics off applies at once and queues the `analytics` record.                      |

**Verification:** `npm run typecheck`; `npx jest` (166 suites, 856 tests); `functions` jest (18 suites, 184 tests); emulator lane `src/export` + `src/erasure` passed; eslint 0 errors (warnings pre-existing). Unverified: device pass, the native folder picker on Android and iOS, a deployed `exportUserData`.

**Follow-ups:**

- [ ] Deploy `exportUserData`; set `EXPO_PUBLIC_EXPORT_USER_DATA_URL` in GitHub `production`.
- [ ] Analytics events held by PostHog are not in the copy.
- [ ] Response size: 250 Sightings × small metadata fits a callable response; revisit if metadata grows.
- [ ] Write the policies; set their URLs; turn on `publishedPolicies`.

### 2026-11-30 — fix

**Purpose:** user asked to rename the account deletion button.
**Change:** "Delete Account" → "Delete My Account" in Settings and in the guard's confirm action (`settingsCopy.deleteAccount`, `accountDeletionCopy.confirm`). Matches "Delete My Data". `flow.accountDeletion.test.tsx` updated.

## 2026-11-30 — fix (single-row segmented control)

**Purpose:** Capture Priority must remain usable at the 2× text scaling cap.
**Change:** `singleRow` `SegmentedControl` supports horizontal scrolling when enlarged labels exceed the row width and brings the saved choice into view after layout.

**Tests:** `SegmentedControl.reflow.test.tsx` verifies large-font layout and saved-choice scrolling.

## 2026-11-30 — fix (navigation and export audit)

**Purpose:** audit findings NAV-1, NAV-4 and NAV-5 left a cleared Submission reachable, hid export picker errors, and placed the last Settings card against the system bar.
**Change:** Delete My Data returns Home after a successful draft discard; export distinguishes native picker cancellation from failure, bounds the request, and removes an incomplete file after a failed write; pushed Settings pages include the bottom safe-area inset. See [Delete My Data](2026-11-29-feat-537-delete-sightings.md) and [Organizations](2026-11-07-feat-organizations.md) for the related navigation changes.

**Tests:** `flow.userDataDeletion.test.tsx` checks Home navigation after discard; `flow.userDataExport.test.tsx` checks picker failure, both native cancel codes, failed-write cleanup, and the warning if cleanup also fails. Focused Jest, typecheck, and scoped ESLint passed. Native picker behavior and layout remain unverified on a device.

**Correction (2026-12-11, merge):** the export part of this entry did not ship. The [link change below](#2026-12-01--extension-download-my-data-by-link-545) removed the folder picker and its tests. The request timeout has no equivalent in the link client yet.

## 2026-11-30 — fix (P3 Settings audit)

**Purpose:** the Settings audit found a missing iOS keyboard header offset, cramped Capture Priority labels at enlarged text, photo labels outside the copy owner, and a provider hint that directed people toward account deletion.
**Change:** Settings pages use the native header height for keyboard avoidance. The one-row Capture Priority control scrolls horizontally when enlarged labels need more width, keeping equal-width options; it reveals the saved choice when the row first lays out. Photo labels live in `settingsCopy`. Provider accounts with no configured switch show their sign-in status without a delete-account hint; the [sign-in-method decision](../agents/ui-ux/decision-records/sign-in-method.md) reflects the user's direction. The PrivacyScreen link finding was excluded by request.

**Tests:** `SegmentedControl.reflow.test.tsx` checks the enlarged one-row contract; `flow.signInMethod.test.tsx` and `flow.providerSwitch.test.tsx` check the provider card without the hint. Typecheck, scoped ESLint, and focused Jest passed. Native keyboard and enlarged layout remain unverified on a device.

## 2026-12-01 — refactor (settings test controls)

**Purpose:** audit of how Settings tests drive user actions. Several stubbed app modules instead of using the libraries' test resources, so they could not catch client bugs.
**Change:**

- Hub: `renderRouter` (`expo-router/testing-library`) with the app's own route modules replaces the mocked `router.push` plus a file-exists check. Each row lands on its page; Privacy and Data opens the Data Usage Agreement.
- Delete My Data: MSW answers `deleteUserData` (was a mocked `deleteUserDataOnServer`); the real PostHog SDK replaces the mocked `posthogClient`. Assertions read SDK state: opted out at request time, new distinct id after success.
- Provider switch: MSW answers `unlinkProvider` (was a mocked `unlinkProviderOnServer`). Refusal mapping is now under test; the `no-fallback` case asserts its own message.
- Communications: the blanket `console.error` silencer now fails on any error source other than the two handled failures.
- New: Usage Analytics both ways; Theme; Haptic Feedback; policy links hidden until published and each opening its own URL (`policyLinks.test.tsx`).
- Dropped per-file `jest.restoreAllMocks` (config sets `restoreMocks`).

**Finding (not changed):** after a successful or lost unlink, `useProviderSwitch` refreshes the account again after `unlinkProviderOnServer` already did.

**Verification:** `npm run typecheck`; eslint; `npx jest` (169 suites, 833 tests). Mutation checks failed the new tests as expected: a hub path typo, no PostHog stop before the request, a dropped `no-fallback` refusal, swapped policy URLs.

## 2026-12-01 — fix (audit follow-ups)

**Purpose:** correct the three problems the settings test audit surfaced.
**Change:**

- `unlinkProviderOnServer` owns the account re-read. A failed re-read is reported and no longer turns a confirmed unlink into a failure, or a lost answer into another error. `useProviderSwitch` dropped its second re-read after success and after `UNLINK_UNCONFIRMED`.
- Removed the account deletion test for a sign-out during the token refresh: that overlap needs millisecond timing, not a real user. Removed its Delete My Data twin in `userDataDeletion.test.ts` for the same reason.
- `flow.settingsHub.test.tsx`: Account's Manage Memberships opens `/organizations` through the real route, answered by `fakeOrganizationsService`.

**Tests:** `unlinkProvider.test.ts` adds two cases that failed before the fix (re-read fails after success; re-read fails after a lost answer). `flow.providerSwitch.test.tsx` asserts one re-read per switch again.

**Verification:** `npm run typecheck`; eslint; `npx jest` (169 suites, 835 tests).

## 2026-12-01 — fix (Back from the Settings hub)

**Purpose:** owner rule: Back from the hub returns to the previous screen, unless that screen was a Settings page.
**Change:** `(home-tabs)/_layout.tsx` sets `backBehavior="history"` on `NativeTabs` (default `initialRoute` sent Android Back to Home). Settings pages sit on the root stack, outside tab history, so they are skipped. Side effect: Back on any tab returns to the previously visited tab.

**Tests:** `flow.settingsBack.test.tsx` (real tab layout, Android Back): Sightings → hub → Account → Back → Back lands on Sightings; location picker gear → hub → Back lands on the picker. Both failed before the fix.

**Verification:** `npm run typecheck`; eslint; `npx jest` (170 suites, 836 tests). Unverified: device pass; iOS, where the hub has no Back control.

## 2026-12-01 — refactor (remove the Settings gear)

**Purpose:** owner decision: the gear on the location picker header added complexity and visual noise without a real need.
**Change:** `src/app/submission/_layout.tsx` drops its `headerRight` gear and the per-step overrides that hid it; `navigationCopy.openSettings` removed. "Configure shared fields in Settings" on Submission Details is now the only way into Settings from a Sighting in progress.

**Tests:** `flow.settingsBack.test.tsx` now opens Settings from that link instead of the gear; Back still returns to the Sighting.

**Verification:** `npm run typecheck`; eslint; `npx jest` (170 suites, 836 tests). Unverified: device pass.

## 2026-12-01 — extension (Download My Data by link, #545)

**Purpose:** serve the copy as a short-lived link instead of saving it through a folder picker ([ADR-0011](../adr/0011-data-export-links.md), [spec](../planning/grilling/2026-12-01-reorg-settings-export-link-spec.md)).
**Change:**

- Server: `ExportLinkStore` port (`functions/src/export/exportLinks.ts`) with the Firebase adapter (`exportLinkStore.ts`): copy at `exports/{uid}/{exportId}.json`, record at `dataExports/{uid}/exportLinks/{exportId}`, V4 signed URL for one hour. `exportUserData` answers `{ url, expiresAt }` and reuses a link with at least 10 minutes left. Emulator lane: download-token URL.
- Erasure: `deleteAccount` and `deleteUserData` call `exports.deleteAll(uid)`.
- Config: TTL on `exportLinks.expireAt` (`firestore.indexes.json`, with the asc/desc indexes the live-link query needs); `storage.lifecycle.json` deletes `exports/` after a day. `storage.rules` and `firestore.rules` already deny clients.
- App: `src/workflows/user-data-export/` (`requestExportLink`, `useUserDataExport`) replaces the settings hook and lib; Privacy and Data opens the link with `Linking.openURL`. Folder picker and success dialog removed.

**Tests:**

| Test file                                                                             | What it verifies                                                                                             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `functions/src/export/__tests__/exportUserData.test.ts`                               | Token uid only; live link reused; nearly spent link replaced; failed read stores nothing.                    |
| `functions/src/export/emulator-tests/exportUserData.emulator.test.ts`                 | Copy served by its link; record found again; `deleteAll` spares a longer uid.                                |
| `functions/src/erasure/emulator-tests/{eraseAccount,deleteUserData}.emulator.test.ts` | Erasure removes the caller's copies and records only.                                                        |
| `__tests__/rules/storage.test.ts`                                                     | No client reads or writes `exports/`.                                                                        |
| `flow.userDataExport.test.tsx`                                                        | Opens the server's link; failure, non-link answer, lost answer or browser failure opens nothing and says so. |

**Verification:** `npm run typecheck`; eslint (0 errors); `npx jest` (170 suites, 838 tests); `functions` jest (18 suites, 188 tests); emulator lane `src/export` + `src/erasure`; `npm run test:rules`. Unverified: signing on deployed Functions, the TTL policy and lifecycle rule live, a device pass.

**Follow-ups (human):**

- [ ] Grant the Functions service account Service Account Token Creator on itself.
- [ ] Deploy `firestore.indexes.json` and the functions; apply `storage.lifecycle.json` (merge with any existing rules).
- [ ] Set `EXPO_PUBLIC_EXPORT_USER_DATA_URL` in GitHub `production`.

## 2026-12-11 — fix (Download My Data timeout)

**Purpose:** the link client had no time limit. A stalled request left Download My Data busy until the app restarted. The 2026-11-30 picker fix had one, but it did not ship.
**Change:** `requestExportLink` aborts after `EXPORT_USER_DATA_TIMEOUT_MS`, covering the token refresh and the request. The default is 60 s, the callable's own limit. `EXPO_PUBLIC_EXPORT_USER_DATA_TIMEOUT_MS` overrides it at bundle time; `asTimeoutMs` rejects a value a timer cannot use and keeps the default.

**Tests:**

| Test file                      | What it verifies                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `flow.userDataExport.test.tsx` | A server that never answers opens nothing, says so, and frees the button.              |
| `asTimeoutMs.test.ts`          | Whole positive values within the timer limit pass; typos, zero and overflow fall back. |

**Verification:** `npx tsc --noEmit`; `npx expo lint`; `npx jest` (169 suites, 819 tests); `functions` jest (16 suites, 182 tests). The new flow case failed before the fix. Unverified: a device pass.

## 2026-12-12 — extension (a day to download)

**Purpose:** a one-hour link gave a person too little time to download their data. The owner asked for at least 24 hours. A single signed link cannot last that long: `signBlob` guarantees verification for only 12 hours after signing ([ADR-0011 amendment](../adr/0011-data-export-links.md)).
**Change:**

- A copy is kept 24 hours. Each request in that day signs a fresh link to the same copy, up to 12 hours and never past the copy. Under an hour left, a new copy is built. `exportLinks` records hold `{ path, createdAt, expireAt }`, with no link.
- The record is written before signing, so a failed signing leaves one reusable copy, not one per retry (review LOGIC-1, [logic audit](../reviews/2026-12-12-code-audit-logic.md)).
- `storage.lifecycle.json` deletes `exports/` after two days, so a copy outlives its last link.
- ADR-0012 now records the app timeout as shipped.

**Tests:**

| Test file                                                             | What it verifies                                                                                                                                            |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `functions/src/export/emulator-tests/exportUserData.emulator.test.ts` | The real store: 12-hour first link; a later link stops with the copy; under an hour left, none; a failed signing leaves one copy the next request links to. |
| `functions/src/export/__tests__/exportUserData.test.ts`               | The callable reuses a copy within its day and builds a new one when it is nearly spent.                                                                     |

**Verification:** the emulator lane (`npm run test:organizations:emulator` via `scripts/run-rules-tests.mjs --organizations`): 11 suites, 65 tests. Dropping the clamp to the copy's expiry fails the new store test. Unverified: production signing, and the lifecycle and TTL policies on the live project.

**Follow-ups (human):**

- [ ] Apply the changed `storage.lifecycle.json` (merge with any existing rules).

## 2026-12-12 — fix (PR #566 review)

**Purpose:** fix the review findings with an obvious answer ([PR review](../reviews/2026-12-12-pr-review.md) and the five lens audits of that date).
**Change:**

- Download My Data: the file opens with a `readme`. Its first line gives the retrieval time in UTC, and it says later changes are not included. The owner ruled that a copy as of retrieval is correct ([ADR-0011](../adr/0011-data-export-links.md)).
- Server: a failed record write deletes the saved copy (LOGIC-1). Metadata reads run at most ten at a time (LOGIC-4). Erasure also deletes Download My Data copies (LOGIC-8). A shared `CallableRequest` type lives in `functions/src/callable.ts` (MVVM-8).
- Client: `withDeadline` and `postCallable` in `src/shared/lib/` serve the export, consent, unlink and deletion calls (DUP-1, DUP-2). The export hook aborts on unmount, so leaving the page opens nothing (LOGIC-5).
- Settings layout and dialogs moved to `settings/components/`, with local prop types (MVVM-5). The deletion hooks expose `available` (MVVM-4). The policy links and the published-policies rule moved to `settings/lib/openPolicy.ts` and `settings/config/policies.ts`. A failed policy link shows a message. `capturePriorityOf` reads a stored pair (MVVM-3).
- Delete My Data goes Home only when a draft was open (NAV-3). The Account and Privacy links use `router.navigate`.
- Also in this PR: `locationStatus` in `draft-submission/lib/status.ts` feeds the create screen's location label, spoken label and icon (MVVM-6). The camera's Library-source gate has its test back (MVVM-T-1), and the controls test is named for its hook (MVVM-T-4). The emulator punchlist moved to `docs/test-drives/run-notes/`. `.env.example` marks the mock flags as emulator-only. `scripts/cloud-setup.sh` checks the gitleaks checksum.
- `SegmentedControl` keeps a gap and track padding on one row (STYLE-1). The `AppButton` spinner takes the icon's slot (STYLE-2).

**Tests:**

| Test file                                                                         | What it verifies                                                                       |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `functions/src/export/__tests__/exportUserData.test.ts`                           | The readme comes first and names the retrieval time.                                   |
| `functions/src/export/__tests__/signExportUrl.test.ts`                            | The signed link's version, action, expiry, file name and type.                         |
| `functions/src/__tests__/concurrency.test.ts`                                     | `forEachLimit` never runs more than its limit.                                         |
| `src/shared/lib/__tests__/deadline.test.ts`                                       | The timeout wins over the abort it causes; a caller's abort is joined.                 |
| `src/features/settings/screens/settings/__tests__/flow.userDataExport.test.tsx`   | A stalled token times out; one request per double tap; leaving the page opens nothing. |
| `src/features/settings/screens/settings/__tests__/flow.userDataDeletion.test.tsx` | With no draft open, the user stays on the page.                                        |
| `src/features/settings/screens/settings/__tests__/policyLinks.test.tsx`           | A device that cannot open a policy says so.                                            |
| `src/features/settings/screens/settings/__tests__/flow.settingsBack.test.tsx`     | Back from Privacy and Data, pushed over Submission Details, returns there (NAV-T-1).   |
| `src/features/settings/config/__tests__/capturePriority.test.ts`                  | Each priority's stored pair reads back as itself.                                      |

**Verification:** `npx tsc --noEmit` and `npx expo lint`: clean. Jest: 172 suites, 846 tests. Functions: 18 suites, 184 tests. Emulator lane: 11 suites, 65 tests. Removing `&& hadDraft` fails the new deletion case.

## 2026-12-12 — refactor (MVVM pass on PR #566)

**Purpose:** take business rules out of the Settings pages and the email retry component, and remove a triplicated provider-name map.
**Change:**

- `usePreferences` (`settings/hooks/`) owns the Preferences page: theme and haptics saves, the Photos and Developer toggle groups, and capture priority. `capturePriorityVisible` (`settings/config/capturePriority.ts`) holds the flag-and-platform rule the screen used to compute.
- `useAnalyticsChoice` (`settings/hooks/`) reads the analytics choice; undecided reads as off. Privacy and Data no longer reads the consent store.
- The Download My Data, Delete My Data and account deletion hooks fold "signed in" into `available`. The Account and Privacy pages no longer read the auth store.
- `useProviderSwitch` returns `providerName`. The Account page and `ProviderSwitchDialog` dropped their own copies of the provider-name map.
- `useEmailSyncRetry` (`permissions/hooks/`) holds the email sync retry. `EmailSubscriptionRuntime` only mounts it.

**Tests:** none added. The existing Settings flow tests cover each moved rule, including the runtime flag flip for capture priority.

**Verification:** `npx expo lint src`: clean. Jest: 172 suites, 846 tests. `npm run typecheck`: one error, in `src/features/history/lib/__tests__/history.test.ts` (`SpotCoordinates` not found). It is already on the branch tip and not from this change.

## 2026-12-12 — refactor (UI component audit on PR #566)

**Purpose:** fix the MVVM pass's open findings, then audit every UI component for hand-rolled, duplicated or poorly built code.
**Change:**

- Runtime components only mount hooks: `useAccountConsentSync`, `useOrganizationsRefresh`, `useResumePendingDeletion`, `useEmailSyncRetry`.
- `useStackForFontScale` gives `ButtonRow` and `ReportCard` one stacking rule. `DeletionWarningDialog` and `BusyDialog` replace copies in the deletion and provider-switch dialogs. The deletion step types live in `settings/config/deletionSteps.ts`.
- `shownInBuild` (`settings/config/buildVisibility.ts`) holds the flag-and-platform rule. `useDevicePreferencesStore` holds theme and haptics.
- Organizations: `useLeaveChoices`, `useOrganizationPermissions` with pure `permissionScope.ts`, and `useSubmissionSharing` hold the rules the cards held. `useSharedPhoto` uses TanStack Query instead of a hand-rolled fetch, abort and retry.
- Auth: `useSignIn` and `useRegistration` hold the form rules. `KeyboardScreen` is the one keyboard-avoiding frame for the auth screens and Settings.
- `PlatformMap` is the one native map. It fixes a bug: the location picker drew Google Maps on iOS, which expo-maps supports only on Android, so no map showed.
- `formatDate` and `formatTime` replace `toLocale*` calls in `DateTimePicker` and the sharing card. Home's reticle corners moved into its stylesheet.
- `history.test.ts` uses `MapPoint`, so the test typecheck passes.

**Tests:**

| Test file                                                                                       | What it verifies                                                             |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/features/draft-submission/screens/location-picker/__tests__/LocationPicker.model.test.tsx` | On iOS the picker draws Apple Maps. It fails 5 of 6 cases on the old picker. |
| `src/features/organizations/sharing/screens/__tests__/flow.sharedSightingsScreen.test.tsx`      | Waits for the second photo request, which TanStack Query batches.            |

**Verification:** `npm run typecheck` and `npx expo lint src __tests__ functions`: clean. Jest: 172 suites, 846 tests. The iOS map change needs a device drive.

## 2026-12-12: settings follow the settings best practices

**Purpose:** make every Settings page follow `docs/references/settings-ux-best-practices.md`: clear, easy to navigate, and uncluttered.
**Change:**

- The hub is one card of `LinkRow`s. Each row shows its page's current value (`useSettingsSummaries`): the account email, the Usage Analytics state, the theme. The app name and version moved to a footer.
- No divider between rows. A divider sits only above a group heading or a footer.
- Preferences: Look and Feel, then Photos. The experimental camera controls sit under an "Experimental Camera" heading, not "Developer Mode".
- Privacy and Data: the Usage Analytics switch, then Your Data (download, then delete). The policies are footer links. Organization sharing moved out of Settings to `/organization-sharing`, reached from the Organizations tab and from Submission Details.
- Account: Email Updates is a switch, not Subscribe and Unsubscribe buttons. The delete card repeats no heading.
- Labels do not repeat their heading: "Keep on Device" and "Performance Checks".
- Rules: the "Settings screens" section of `docs/agents/ui-ux-standards.md`.

**Tests:**

| Test file                                                                                | What it verifies                                              |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `src/features/settings/screens/settings/__tests__/flow.settingsHub.test.tsx`             | Each hub row shows its current value and follows a change.    |
| `src/features/settings/screens/settings/__tests__/flow.communications.test.tsx`          | The Email Updates switch subscribes and unsubscribes.         |
| `src/features/settings/screens/settings/__tests__/flow.settingsBack.test.tsx`            | Back from Organization Sharing returns to Submission Details. |
| `src/features/organizations/membership/screens/__tests__/flow.organizationsTab.test.tsx` | The Organizations tab opens Organization Sharing.             |

**Verification:** `npm run typecheck` and eslint: clean. Jest: 175 suites, 853 tests. A device drive should check the hub summaries and the footers in both themes.

## 2026-12-20 — fix (PR 577 review)

**Purpose:** fix the PR 577 review findings in Settings, email sync, Download My Data and account deletion.
**Change:**

- Delete My Account resets `useDevicePreferencesStore` (`resetToDefaults`), so Settings no longer shows the old theme and haptics after MMKV is cleared.
- The email sync sends nothing while the account has no address or the build has no `EMAIL_SYNC_URL`. The choice stays owed; `useEmailSyncRetry` delivers it once the address arrives. Before, a Subscribe sent a request the backend refused with 400, and a build without the URL settled the debt without sending it.
- `exportUserData` runs up to 180 s, past the app's 60 s wait, so a large account's copy still finishes and the next tap links to it.
- `LinkRow` is announced as a button: it opens a screen in the app, and a link reads as leaving it.
- The deletion callable's doc comment sits on the function again.

Related: [organization sharing](2026-11-09-feat-organization-sharing.md#2026-12-20--fix-pr-577-review), [organization membership](2026-11-09-feat-organization-membership.md#2026-12-20--refactor-pr-577-review), [RAW+JPEG](2026-11-16-raw-jpeg-upload.md#2026-12-20--fix-pr-577-review).

**Tests:**

| Test file                                                                       | What it verifies                                                             |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/workflows/account-deletion/lib/__tests__/wipeDeviceData.test.ts`           | After the wipe, the store shows the system theme and default haptics.        |
| `src/features/permissions/lib/__tests__/emailOptInSync.test.ts`                 | No address or no sync URL: nothing is sent, the debt stays, no dialog shows. |
| `src/features/settings/screens/settings/__tests__/flow.communications.test.tsx` | Subscribe without an address sends nothing until the address is verified.    |

**Verification:** `npm run typecheck`, eslint and Functions `tsc`: clean. Jest: 187 suites, 922 tests. Functions: 18 suites, 184 tests. No device drive.
