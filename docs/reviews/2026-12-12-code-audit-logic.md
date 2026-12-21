# Code audit — logic

Reviewed 2026-12-12 on `chore-merge-settings-ui-camera` at `9227619` (PR #566). Scope: `git diff origin/main...origin/chore-merge-settings-ui-camera -- src functions/src modules` (146 files; `modules/` has no change). All evidence comes from `git show origin/chore-merge-settings-ui-camera:<path>`, never the working tree. `node_modules` was not used, so the review is static: no test was run, and no claim here says a test passes or fails. The two merge commits `880aec7` and `e1064b1` were read with `git show --remerge-diff`.

Focus: Download My Data by signed link (`functions/src/export/*`, `src/workflows/user-data-export/*`, erasure cleanup), the new client timeout (`EXPORT_USER_DATA_TIMEOUT_MS`, `asTimeoutMs`), Delete My Data, unlink-provider re-read, Settings reorganization, History map chooser, buttons-while-loading, permissions changes, merge resolutions.

## Summary

- 0 P1, 1 P2, 7 P3 (batched, LOGIC-2 to LOGIC-8), 1 P2 and 2 P3 test findings. No bug found that loses user data or shows wrong data as right.
- **P2, partial failure.** `ExportLinkStore.create` writes the full personal-data copy to Storage before it signs the link and writes the record. If signing fails (the documented missing Token Creator role) or the Firestore write fails, the copy is left with no record. Every retry builds and stores another one. Only a lifecycle rule applied by hand removes them, and `firebase deploy` does not apply it (LOGIC-1).
- **P2, test gap.** No test runs the production signing branch, the `expires` arithmetic or the `current()` expiry boundary. The emulator lane swaps in a token URL that never expires, and the unit lane fakes the whole store with its own copy of the expiry rule (LOGIC-T-1).
- **Pending 24 h design change.** Four settings must move together: `EXPORT_LINK_TTL_MS`, the 10-minute `EXPORT_LINK_MIN_REMAINING_MS`, the lifecycle `age: 1` rule, and ADR-0011's "under 12 hours" signing limit. The reuse margin means a reused link can have 10 minutes left, so "at least 24 hours" cannot hold for a reused link. See _Facts for the 24 h change_.
- **Merge resolutions are clean.** `880aec7` dropped the folder-picker export and its timeout on purpose, and the same timeout returns in `9227619` on the link client. `e1064b1` only keeps a removed agent file removed and merges two doc entries. I found no dropped behavior in src or functions. ADR-0012 still says the timeout has not shipped (stale, LOGIC-8).
- Checked and found sound: sync-queue ordering and stale-choice guards in `saveEmailOptIn`, the unlink re-read (the server's answer stands), the TTL index overrides, uid-prefix isolation in export and erasure, and `Promise.race` cleanup in `requestExportLink`.

## Findings

### LOGIC-1 — P2: A failed signing or record write leaves an unreferenced full copy in Storage, and each retry adds another

**Where:** `functions/src/export/exportLinkStore.ts:103-118` · **Basis:** source · **Confidence:** confirmed

**Evidence:**

```ts
await file.save(body, { resumable: false, contentType: 'application/json' })
const expires = new Date(now.getTime() + EXPORT_LINK_TTL_MS)
const url = await sign(file, expires, exportFileName(now))
// The file first: a record never points at nothing. A file without a
// record is removed by the bucket's lifecycle rule.
await exportRecords(uid).doc(exportId).set({ path, url, createdAt, expireAt })
```

The comment accepts an orphan file and relies on the lifecycle rule. Three facts weaken that.

- Nothing catches a failure of `sign` or `set`, so nothing deletes the file.
- `current()` reuses a link only through a record, so a failing call leaves nothing to reuse. Every tap runs the whole build and stores a new copy.
- `storage.lifecycle.json` is not in `firebase.json`. ADR-0011 and `docs/agents/backend.md:65-69` say it is applied by hand with `gcloud storage buckets update --lifecycle-file`, and that the command replaces the bucket's whole lifecycle config.

**Human path / failure scenario:**

1. The function is deployed before the Functions service account holds Service Account Token Creator on itself. ADR-0011 says every request then fails.
2. A user taps Download My Data. `file.save` succeeds, `getSignedUrl` rejects, and the user sees "Could not download data".
3. The user taps again, three times in a minute. Three more copies are stored under `exports/{uid}/`. Each holds the account email, consent history and Sighting metadata.
4. No record exists, so no link is reused. Until someone applies the lifecycle rule by hand, the copies stay. Only erasure's prefix delete removes them.

The same happens when Firestore is briefly unavailable at the `set`.

**Fix:** In `create`, wrap sign and `set` in `try`/`catch`. On failure run `await file.delete({ ignoreNotFound: true })`, then rethrow. Keep the lifecycle rule as the backstop for a crash between the two steps. Reuse `exportPrefix`/`bucket()` already in the file.

---

### LOGIC-2 — P3: The reuse rule serves a stale copy, and the 24 h change lengthens that window

**Where:** `functions/src/export/exportUserData.ts:92-95`, `exportLinkStore.ts:83-98` · **Basis:** source · **Confidence:** confirmed

**Evidence:**

```ts
const live = await links.current(uid, now)
if (live) return live
```

**Human path:** A user taps Download My Data at 10:00, then submits a new Sighting or changes their email choice, and taps again at 10:30. They get the 10:00 file. Nothing in the app says so (`exportedAt` is inside the file only), and nothing lets them ask for a fresh copy. This is by design in ADR-0011 ("repeated taps build one copy"), so it is P3. With a 24 h link the stale window grows from under an hour to a day.

**Fix:** None needed now. For the 24 h change, decide whether staleness is acceptable, or show `expiresAt` and the copy time in the app. The client discards `expiresAt` today (`useUserDataExport.ts:25`).

---

### LOGIC-3 — P3: An export still running can finish after erasure or Delete My Data and leave a copy

**Where:** `functions/src/export/exportUserData.ts:92-95`, `functions/src/erasure/deleteUserData.ts:107`, `functions/src/erasure/eraseAccount.ts:83` · **Basis:** source · **Confidence:** plausible

**Evidence:** `deleteAll` runs once. The export has no fence against it, unlike Submissions (`fenceSubmissions`).

**Failure scenario:** The client aborts at 60 s, but the server may still be building, because the client timer starts before the token fetch and the request. A heavy account (see LOGIC-4) taps Download, gets the failure dialog, then starts Delete My Data. The late export then stores a copy that holds the Sightings just deleted. In Delete My Data the account stays, so the copy and its link live at least an hour, and the file lives until the lifecycle rule runs (at least a day). This needs a slow export, so it is rare.

**Fix:** In `handleExportUserData`, re-check just before `links.create` that the account is not erasing. Reuse the `erasing` marker in `submissionBackupAccounts` that `backupStopped` reads. Or accept the narrow window and say so in ADR-0011.

---

### LOGIC-4 — P3: A heavy account can never finish an export inside 60 s, and the timeout comment points the wrong way

**Where:** `functions/src/export/adapters.ts:34-44`, `src/workflows/user-data-export/lib/exportLink.ts:10-11`, `src/shared/config/constants.ts` (`EXPORT_USER_DATA_TIMEOUT_MS` doc) · **Basis:** source · **Confidence:** plausible

**Evidence:**

```ts
for (const file of files) {
  ...
  if (parsed.isMetadata) { const [contents] = await file.download()
```

Each `metadata.json` is downloaded one at a time. The cap is 250 Submissions per account (`MAX_SUBMISSIONS_PER_UID`). `exportUserData` sets no `timeoutSeconds` (`index.ts:373`), so the default 60 s applies. The comment says the client gives up at "the callable's own time limit: past it the server has already stopped". The client's timer starts earlier than the server's, so the client gives up first, never after.

**Failure scenario:** An account near the cap needs more than 60 s. The server is killed, nothing is stored, and every retry restarts from zero. A retry after a near-miss does find a stored copy through `current()`, which is good.

**Fix:** Download the metadata files with a small concurrency (the sweep already uses `SWEEP_DELETE_CONCURRENCY`), or raise `timeoutSeconds` with the client value. Correct the comment.

---

### LOGIC-5 — P3: The link request is not cancelled when the user leaves the page, so the browser can open later

**Where:** `src/workflows/user-data-export/hooks/useUserDataExport.ts:25-26` · **Basis:** source · **Confidence:** confirmed

**Evidence:**

```ts
const { url } = await requestExportLink()
await Linking.openURL(url)
```

**Human path:** The button stays busy while the server builds the copy (ADR-0012: "until the user leaves the page"). The user taps Back after 20 s. The request continues for up to 40 s more, then the browser opens a file download over whatever screen the user is on.

**Fix:** Keep an `AbortController` in the hook, abort on unmount, and pass the signal to `requestExportLink`. Or skip `openURL` when unmounted.

---

### LOGIC-6 — P3: Pressing the pin of a single abandoned draft does nothing, with no feedback

**Where:** `src/features/history/screens/feralReports/index.tsx:51-56` · **Basis:** source · **Confidence:** confirmed

**Evidence:**

```ts
const action = sightingCardAction(cache, resumableId)
if (action === 'resume') router.navigate('/submission/create')
else if (action === 'view') router.push(...)
```

`sightingCardAction` returns `null` for an In Progress row that is not the resumable draft (`history.ts:121-127`). Before this change the pin opened `sightingIds[0]` whatever it was.

**Human path:** History tab → a pin made by an abandoned draft with a location → tap. Nothing happens. The card list does the same, but that card is visibly not a button; a map pin is.

**Fix:** Give an abandoned draft's pin the same chooser dialog (cards are shown there, unpressable) or leave such Sightings off the map.

---

### LOGIC-7 — P3: A stalled email-list call blocks every later email sync

**Where:** `src/features/permissions/hooks/saveEmailOptIn.ts:7,35`, `src/features/permissions/lib/syncEmailSubscription.ts:17` · **Basis:** source · **Confidence:** plausible

**Evidence:** One module-level `emailSyncQueue` runs syncs in order, and `fetch(EMAIL_SYNC_URL, ...)` has no timeout or abort. React Native's Android network client has no default read timeout, so a dead connection can hold the request for a long time.

**Human path:** The user subscribes on a dead Wi-Fi; the request hangs. They tap Unsubscribe. The queue holds that sync behind the hung one. The store already shows Unsubscribed and no error appears. It is delayed, not lost: the debt is persisted and retried on foreground, network change or restart. This PR adds timeouts for organization and export requests for the same reason.

**Fix:** Pass an `AbortSignal` with a timeout (as `requestExportLink` does) in `syncEmailSubscription`. Related copy: after a failed revocation the dialog says "Try again" (`text.ts:223`), but the control now reads Subscribe and the retry is automatic. Reword it ("We will retry").

---

### LOGIC-8 — P3: Docs and comments are stale after the timeout shipped (batched)

- `docs/adr/0012-download-my-data-tiers.md` ("Later release, client: bound the link request with a timeout" and "keeps the busy state ... until the timeout ships"). `9227619` ships the timeout. Docs handoff.
- `functions/src/erasure/deleteUserData.ts:60-89` lists four ordered steps; the new `exports.deleteAll` step (line 107) is not in the list. A failure there happens after Sightings are deleted and before the analytics epoch advances. The retry is safe, and the app shows the generic retry message while the device list still shows the deleted Sightings until the retry succeeds (`useUserDataDeletion.ts:128-135`).
- `functions/src/export/exportUserData.ts:99-100` says "a copy is never silently partial", but `adapters.ts:41-43` turns an unparsable `metadata.json` into `metadata: null` with no flag.

## Facts for the pending 24 h link change

This is not a bug report; these are the interactions the change must handle.

1. **One constant, two sinks.** `EXPORT_LINK_TTL_MS` (`exportLinks.ts:14`, 1 h) sets both the V4 `expires` and the record's `expireAt` (`exportLinkStore.ts:107-118`), so they cannot drift. The client ignores `expiresAt`.
2. **Reuse margin.** `EXPORT_LINK_MIN_REMAINING_MS` (`exportLinks.ts:17`, 10 min) lets `current()` hand out a link with 10 minutes left. With a 24 h TTL, a reused link can have far less than 24 h. To promise "at least 24 h" on every answer, either set TTL to 24 h plus the longest reuse age and raise the margin, or stop reusing. The unit test `builds a new copy once the link is nearly spent` follows the constants, so it adapts.
3. **Lifecycle rule.** `storage.lifecycle.json` deletes `exports/` objects at `age: 1`. Age counts whole days from upload and the rule runs with up to a day of lag. A 24 h link would then die at the same time as its file, or earlier. Use `age: 2` or more. A rule change can take up to 24 h to apply, and the `gcloud` command replaces the whole lifecycle config (ADR-0011, `backend.md:65-69`).
4. **Firestore TTL.** The policy on `exportLinks.expireAt` (`firestore.indexes.json`) deletes records up to about a day after `expireAt`. `current()` filters on `expireAt` itself, so a longer TTL needs no change. TTL deletes only the record, never the file.
5. **ADR-0011 signing claim.** "A signed URL must stay under 12 hours: `signBlob` keys rotate" (ADR-0011 line 22; comment at `exportLinks.ts:13`) is in direct conflict with 24 h. I did not verify that claim against Google's documentation. Settle it before the change, and amend the ADR.
6. **Exposure.** The link needs no sign-in and sign-out does not revoke it (ADR-0012). It is stored in browser history. Re-authentication is not shipped. Erasure and Delete My Data delete the file, so the link dies at once whatever the TTL.
7. **Other places that say "one hour".** ADR-0011 lines 7, 22, 32; ADR-0012 line 35; `backend.md:57`; `functions/src/index.ts:369`. A bucket-level concern: the three Storage triggers (`onSubmissionSubmitted`, `onSubmissionDeleted`, `onSubmissionBackup`) also fire for `exports/` objects. All return early because `parseSubmissionObject` is null, and the daily sweep lists only `submissions/`. They do not touch export copies.

## Test findings

### LOGIC-T-1 — P2 (coverage gap): Nothing runs the production signing branch, the expiry arithmetic or the `current()` boundary

**Where:** `functions/src/export/exportLinkStore.ts:64-66` (emulator branch), `functions/src/export/__tests__/exportUserData.test.ts:55-77` (`fakeLinks`), `functions/src/export/emulator-tests/exportUserData.emulator.test.ts:149-170` · **Basis:** test-read · **Confidence:** confirmed

**Evidence:** `signExportUrl` returns `emulatorDownloadUrl(file)` when an emulator host is set, a token URL that never expires and ignores `expires`. The unit test builds `fakeLinks`, whose `current` and `create` reimplement the expiry rule (`Date.parse(expiresAt) - now >= EXPORT_LINK_MIN_REMAINING_MS`). So the `it('builds a new copy once the link is nearly spent')` case tests the fake against the constants, not the Firestore query.

**Mutations that pass:** drop `version: 'v4'`, `responseDisposition` or `responseType` from `getSignedUrl`; compute `expires` from the wrong base; drop the `+ EXPORT_LINK_MIN_REMAINING_MS` margin; drop `.orderBy('expireAt','desc')`. The emulator test only proves that a fresh record is found.

**Fix:** Inject a `sign` that records `expires` (the `config.sign` seam exists) and assert it equals `now + EXPORT_LINK_TTL_MS`. In the emulator test, seed an expired record and a nearly spent one and assert a new copy is built. Drop the in-memory expiry logic from the unit fake: use the real store over the emulator for `current`.

### LOGIC-T-2 — P3 (misses regressions): The timeout test cannot tell abort from a bare race

**Where:** `src/features/settings/screens/settings/__tests__/flow.userDataExport.test.tsx:119-134` · **Basis:** test-read · **Confidence:** confirmed

**Evidence:** The test stalls the server with `delay('infinite')` and a 50 ms timeout, then asserts the dialog and a non-busy button. Removing `controller.abort()` or the `signal` argument still passes, because the race rejects either way. A stall in `authProvider.getToken` (the case the code comment names) is not tested. The "second tap while busy" check from the dropped picker test (`880aec7`) has no equivalent; the busy `AppButton` and the `running` ref both guard it.
**Fix:** Add a case where `getToken` never resolves, and assert the abort signal fires (spy on `AbortController.prototype.abort` or check `request.signal.aborted` in the MSW handler).

### LOGIC-T-3 — P3 (coverage gap): Unit coverage of the ledger leave/replace rules and the member projection was deleted

**Where:** `functions/src/organizations/__tests__/permissions.test.ts` (deleted, 95 lines) · **Basis:** test-read · **Confidence:** plausible

The removed tests pinned `sharedSighting` (no contact, source id or unselected detail leaks) and `mutateLedger` `blockOrganization`/`replaceOrganization`/`unblockOrganization`. No remaining non-emulator test names those events. `emulator-tests/leave.model.test.ts` and `sharedAccess.model.test.ts` cover the flows, but only in the emulator lane. Check that lane runs in CI, or restore the leak assertion as a plain unit case, since it guards privacy.

## Handoffs

- `duplication`: `src/workflows/user-data-export/lib/exportLink.ts:38-79` is a third hand-rolled callable client beside `unlinkProviderOnServer` and `deleteUserDataOnServer`, each with its own token, `fetch` and error-body parsing. Only this one has a timeout. A shared helper would give all three one.
- `navigation-ui`: `feralReports/index.tsx:44-104` renders the Sighting chooser inside the screen. Check Android Back with the dialog open and the dialog's stacking above `AlertHost`. Check `goHome()` after Delete My Data (`useUserDataDeletion.ts:167`): it runs even with no draft, so the user always leaves Privacy and Data (intended per `2026-11-30-reorg-settings.md`, not verified on device).
- `mvvm`: `useCommunications.ts` calls `saveEmailOptIn`, which lives in `features/permissions/hooks`, from `features/settings`. Direction is allowed; flagging only that the sync queue is module state outside React.
- `aesthetics-tokens`: `AppButton.styles.ts` `spinner: { position: 'absolute', end: theme.spacing.xs }` overlays the label. At a long label or large text the spinner can overlap it; not checked visually.

## Not reviewed

- Visual layout, tokens and copy tone (other lenses).
- Whether `getSignedUrl` through IAM `signBlob` behaves as ADR-0011 says in production, and Google's real limits on signed-URL life: I had no network or project access.
- `functions/src/organizations/**` beyond the export adapters and the erasure call (the diff there is import reordering only).
- Native code and device behavior (`Linking.openURL` with a signed URL, Android Back with `backBehavior="history"`, `dismissTo('/')` landing on Home).
- Prior-audit findings (`2026-11-24-code-audit-logic.md`, LOGIC-1 to LOGIC-6) in the draft, upload and erasure areas: this diff does not touch them, so I did not re-check whether they are fixed.
- Tests I did not run; `node_modules` was not used.

## Docs read

- `docs/agents/code-review-protocol.md` — scope, evidence, severity, report format.
- `docs/agents/domain.md` — Language section (Submission, Live fix, Consent record, Sign-in terms).
- `docs/agents/testing.md` — test policy, mocks table, flow-test rules (read to the "Writing interactions" section).
- `docs/PROJECT_STRUCTURE.md` — layout and workflow folders (first 40 lines).
- `docs/adr/0011-data-export-links.md` and `docs/adr/0012-download-my-data-tiers.md` — full.
- `docs/agents/backend.md` — only the Download My Data entry (lines 55-80); the rest was not read.
- `docs/reviews/2026-11-24-code-audit-logic.md` — head only, for format and prior findings.
- `docs/implementations/2026-11-30-reorg-settings.md` — the audit, correction and P3 entries (lines 130-150, 232).
- `docs/planning/grilling/2026-12-01-reorg-settings-export-link-spec.md` — grep only, lines on TTL and lifecycle.
- ADRs 0005, 0008 and 0009 were not opened (grep only); the export area depends on 0008/0009 only through Firestore being server-only, which `firestore.rules` shows directly.
- Merge commits `880aec7`, `d13c5e2`, `e1064b1` via `git show --remerge-diff`; `1fa0f5f` and `73525c0` by file list.
