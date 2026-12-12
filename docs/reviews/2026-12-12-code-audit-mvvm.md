# Code audit — MVVM

Reviewed 2026-12-12 on `chore-merge-settings-ui-camera` at `9227619` (PR #566). Scope: `git diff origin/main...origin/chore-merge-settings-ui-camera -- src functions/src modules` (146 files). Key areas: Settings reorganization (`src/features/settings`, `src/app/settings`), `src/workflows/user-data-export`, `src/workflows/user-data-deletion`, History map chooser (`src/features/history`), shared UI atoms and molecules, permissions lib, auth hooks, `functions/src/export`. All evidence read with `git show origin/chore-merge-settings-ui-camera:<path>`; the working tree was not used.

## Summary

- The layering is mostly sound. I checked all 1,058 `@/src/...` import lines on the branch (non-test) against the level table: no level violation, no feature importing a workflow from non-screen code, no `../` in `src/`, no shared-to-feature import, no screen imported by a non-screen. The three new `src/app/settings/*.tsx` routes are one-line re-exports.
- The most important MVVM problem is the email-sync Model (MVVM-2). It is a non-hook module in `hooks/` with a mutable module queue and a retry policy, and it opens a dialog. The new background `EmailSubscriptionRuntime` calls it, so a retry with no user action can raise "Could not update Email Updates" on whatever screen is showing.
- History's new map chooser puts the "what does opening a Sighting do" rule in two Views (MVVM-1). The spot-to-Sightings derivation also sits in the screen, tested only with the hook and the map mocked.
- The Settings pages are Views that read raw stores, env URLs and module-level config, and `PreferencesScreen` still derives Capture Priority inline (prior MVVM-9, unfixed). Placement of `SettingsPage` and the dialogs under `screens/` lets them skip the level rule.
- One test regression in the lens: the PR deleted the only assertions that guard the camera's `source === 'library'` and `restoring` gates in `useCapturedPhotoWorkflow` while the guards remain (MVVM-T-1).
- Counts: P1 0; P2 3 (MVVM-1, MVVM-2, MVVM-T-1); P3 9 (MVVM-3 to MVVM-8, MVVM-T-2 to MVVM-T-4).

## Findings

### MVVM-1 — P2: "Open this Sighting" is decided in two Views, and the spot chooser's derivation lives in the screen

**Where:** `src/features/history/screens/feralReports/index.tsx:45-58`, `:85-95`; `src/features/history/components/ReportCard.tsx:47`, `:90-98` · **Basis:** source · **Confidence:** confirmed
**Evidence:** the screen's pin handler repeats the card's press rule.

```tsx
// feralReports/index.tsx
const action = sightingCardAction(cache, resumableId)
if (action === 'resume') router.navigate('/submission/create')
else if (action === 'view')
  router.push({ pathname: '/sighting/[id]', params: { id: cache.id } })
// ReportCard.tsx
if (action === 'resume') {
  router.navigate('/submission/create')
} else {
  router.push({ pathname: '/sighting/[id]', params: { id: cache.id } })
}
```

`sightingCardAction` (the pure rule) is in `history/lib`, but the mapping from action to route is copied into both Views. The screen also owns `selectedSpot` state, resolves `spot.sightingIds` back to caches with `caches.find` per id, and drops ids it cannot find. `useFeralReports` already returns `caches`, `spots` and `resumableId`, so the ViewModel has everything needed.
**Human path / failure scenario:** a third entry point (a notification, a list in Sighting detail) copies the route mapping again. Someone changes the resume route in one place and a pin press and a card press then open different screens for the same Sighting. The chooser holds a `SightingSpot` snapshot, so after a refresh it keeps showing the old `catCount` and ids while `caches` has changed.
**Fix:** in `history/lib/history.ts` add a pure `sightingRoute(cache, resumableId): Href | null` and `spotPress(spot, caches, resumableId)` returning `{ kind: 'open', route } | { kind: 'choose', caches } | { kind: 'none' }`. Have `useFeralReports` (or a small `useOpenSighting`) expose `openSighting(cache)` and `onSpotPress`, and `ReportCard` call `openSighting`. Store the selected spot's `id` and derive it from the current `spots`, so a refresh cannot leave a stale chooser.

### MVVM-2 — P2: The email-sync Model lives in `hooks/`, holds a module queue, and raises UI from a background retry

**Where:** `src/features/permissions/hooks/saveEmailOptIn.ts:7-62` (queue, retry classification, `showRevocationError`), `src/features/permissions/components/EmailSubscriptionRuntime.tsx:43` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```ts
let emailSyncQueue = Promise.resolve()          // module-level mutable singleton
...
const retryable = status === undefined || status === 429 || (typeof status === 'number' && status >= 500)
...
if (!enabled && latest.choicesUid === uid && latest.emailOptIn === enabled) { showRevocationError() }
```

The runtime retry calls the same function: `enqueueEmailOptInSync(enabled, uid, { freshToken: true })`.
Three problems share one cause. (1) `hooks/` is for hooks and stores (PROJECT_STRUCTURE); this is Model logic (a serialized queue, HTTP status classification, debt settlement) with no React in it. (2) The Model imports `showError` from the UI store and decides when to show a dialog. (3) `enqueueEmailOptInSync` has two callers, a user action and a background retry, and shows the dialog for both.
**Human path / failure scenario:** a user taps Unsubscribe offline. The debt is kept and the failure dialog shows, as designed. Later the app returns to the foreground online while the sync endpoint answers 5xx. `EmailSubscriptionRuntime.retry()` runs on the foreground event, the retry fails, and "Could not update Email Updates" appears over Home or the camera with no user action. This repeats on every foreground, because the debt is still owed.
**Fix:** move the queue and retry into `permissions/lib/emailOptInSync.ts`. It returns a result (`'synced' | 'skipped' | { failed, error }`) and imports no UI. `saveEmailOptIn` (the user-action wrapper) shows the dialog; the runtime only reports the error. Keep `saveEmailOptIn` in `hooks/` only if it stays a thin action; otherwise move it to `lib/` too, since it uses no React.

### MVVM-3 — P3: `PreferencesScreen` still derives a Model value inline and mirrors external state (prior MVVM-9, still unfixed)

**Where:** `src/features/settings/screens/settings/PreferencesScreen.tsx:43-45`, `:51-52`, `:61-65`, `:81-85` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```tsx
const capturePriority = settings.camera_max_detail
  ? settings.camera_motion_priority
    ? 'balanced'
    : 'quality'
  : 'speed'
const [themeMode, setSelectedThemeMode] = useState<ThemeMode>(getThemeMode)
const [hapticsOn, setHapticsOn] = useState(getHapticsEnabled)
```

The inverse mapping is `CAPTURE_PRIORITY_SETTINGS` in `settings/config/capturePriority.ts`, so the rule is split between a View and a config file. The reorganization note says cards moved "unchanged"; the prior audit finding moved with them (`docs/reviews/2026-11-24-code-audit-mvvm.md`, MVVM-9; no fix note exists for that audit). The View also computes `VISIBLE_TOGGLES` at module load from `Platform.OS`, and writes theme and haptics twice (once to the module store, once to local state).
**Human path / failure scenario:** a new Capture Priority value or a third boolean must be edited in the View and in the config, and no test fails if only one changes. Theme or haptics changed elsewhere (a future quick toggle) leaves this page showing a stale local copy.
**Fix:** `capturePriorityOf(settings)` beside `CAPTURE_PRIORITY_SETTINGS`; a `usePreferences()` hook returning `{ themeMode, hapticsOn, capturePriority, toggles, setTheme, setHaptics, setCapturePriority }`. Read the theme and haptics values with `useSyncExternalStore`, as `useDraftBusy` does.

### MVVM-4 — P3: Account and Privacy Views read raw stores, env URLs and config for their visibility rules

**Where:** `src/features/settings/screens/settings/PrivacyScreen.tsx:31-39`, `:48-51`, `:79`, `:112`, `:126`; `AccountScreen.tsx:40`, `:175` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```tsx
{signedIn && (dataExport.available || DELETE_USER_DATA_URL) && (
...
{DELETE_ACCOUNT_URL && signedIn && (
```

`useUserDataExport` returns `available`, but `useUserDataDeletion` and `useAccountDeletion` do not, so the View reads `DELETE_USER_DATA_URL` and `DELETE_ACCOUNT_URL` itself. `PUBLISHED_POLICIES` is derived at module load from `FEATURE_FLAGS` and two URLs, which is why `policyLinks.test.tsx` must remock the constants module. The `signedIn` selector and `useOrganizationsEnabled()` are repeated in both pages. `PrivacyScreen` binds `useConsentStore` directly for analytics (`analyticsOn`, `setAnalyticsAccepted`).
**Human path / failure scenario:** a page-level rule such as "Your Data card needs a signed-in user and at least one action" is re-typed per page; a new action added to one hook is silently left out of the card's outer condition.
**Fix:** make the deletion hooks expose `available` like the export hook. Add `useSettingsAvailability()` (`signedIn`, `organizationsEnabled`, `publishedPolicies`) and a `useAnalyticsChoice()` returning `{ on, set }`. Keep the Views to layout and wiring.

### MVVM-5 — P3: Non-screen files sit in `screens/`, which exempts them from the level rule

**Where:** `src/features/settings/screens/settings/SettingsPage.tsx` (new), `AccountDeletionDialogs.tsx:8`, `UserDataDeletionDialogs.tsx:7`, `index.styles.ts` · **Basis:** source · **Confidence:** confirmed
**Evidence:** `import type { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'` in a settings dialog component. Settings is level 4; workflows are level 9. The same import in `settings/components/` would be rejected ("Features may not import workflows from non-screen code"); it passes only because the file is under `screens/`. `SettingsPage` is a layout component, not a route, and four route screens plus the dialogs share one `index.styles.ts`.
**Human path / failure scenario:** a developer adds more logic to a dialog "because screens may import anything", and the architecture test never sees it.
**Fix:** move `SettingsPage` and the `*Dialogs`/`*Dialog`/`DeletionIdentityStep` files to `settings/components/`, with their prop types imported from a lower unit or declared locally (for a dialog, `ReturnType<typeof ...>` from the screen's own hook result type). Keep `AccountScreen`, `PrivacyScreen`, `PreferencesScreen` and the hub as the only files under `screens/`. Related: `userDataExportCopy` and `userDataDeletionCopy` live in `settings/copy/settingsCopy.ts` but are consumed by the workflows; moving them next to their workflow would stop the workflows reaching up into a feature.

### MVVM-6 — P3: Create screen derives a three-way location status three times in the View

**Where:** `src/features/draft-submission/screens/create/index.tsx:135-162` · **Basis:** source · **Confidence:** confirmed
**Evidence:** the PR adds a third chain for the visible label.

```tsx
{
  showLocationWarning
    ? submissionCopy.location.choose
    : canEditLocation
      ? submissionCopy.location.edit
      : submissionCopy.location.label
}
```

The accessibility label (`:138-142`) and icon (`:146`) each branch on the same `showLocationWarning` and `location_type === 'pin'`.
**Human path / failure scenario:** a fourth status (location denied) is added to the accessibility label and icon but not to the visible label, so a sighted user and a screen-reader user hear different states.
**Fix:** a `locationStatus` value (`'uncertain' | 'manual' | 'acquired'`) from `useCreateSubmission` (or `draft-submission/lib`) with `{ label, accessibilityLabel, tone }`; the View maps tone to an icon.

### MVVM-7 — P3: `useUserDataDeletion.run` is a 130-line Model sequence inside a `useCallback`, and the PR adds navigation to it

**Where:** `src/workflows/user-data-deletion/hooks/useUserDataDeletion.ts:55-182`, new line `:167` (`if (draftDiscarded) goHome()`) · **Basis:** source · **Confidence:** confirmed
**Evidence:** the callback sequences re-authentication, PostHog stop, the server call, epoch bookkeeping, `discardDraft`, cache deletion, `invalidateQueries`, dialog state, a toast and now navigation. All branching on the outcome (`cleared`, `draftDiscarded`, `sent`) is local variables. It is covered only by `flow.userDataDeletion.test.tsx` rendering `PrivacyScreen`.
**Human path / failure scenario:** the next change to the post-erasure cleanup (another cache, another store) is added to this callback; each addition needs a full-screen render to test. A caller that needs the erase without the navigation (Account deletion already has its own copy of similar steps) cannot reuse it.
**Fix:** extract `runUserDataDeletion(uid, password, ports): Promise<Outcome>` into `workflows/user-data-deletion/lib/` with the outcome (`'wrong-password' | 'cancelled' | 'unconfirmed' | 'failed' | { cleared, draftDiscarded }`). The hook maps the outcome to step, dialog and `goHome()`. Unit-test the sequence against real stores. Not urgent: the flow test is strong.

### MVVM-8 — P3: Server units depend on each other through a borrowed request type

**Where:** `functions/src/export/exportUserData.ts:13`, `:74`; `functions/src/erasure/deleteUserData.ts:17` · **Basis:** source · **Confidence:** confirmed
**Evidence:** `export type ExportUserDataRequest = DeleteAccountRequest` in `export/`, while `erasure/deleteUserData.ts` imports `ExportLinkStore` from `export/exportLinks`. The two units now import each other (types only, so there is no file-level cycle). The ports and adapters split itself is clean: the handler takes `DataExportPorts` and `ExportLinkStore`, and `adapters.ts` and `exportLinkStore.ts` hold the Firebase code.
**Fix:** put the callable request type in a neutral module (for example `functions/src/callable.ts`) and import it from both.

## Test findings

### MVVM-T-1 — P2: The only tests of the camera's library-source and restoring gates were deleted; the guards remain

**Where:** `src/features/camera-control/hooks/__tests__/useCapturedPhotoWorkflow.test.tsx` (the removed block), guard at `src/features/camera-control/hooks/useCapturedPhotoWorkflow.tsx:92`, `:144-150` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** the diff removes

```ts
usePhotoStore.setState({ source: 'library' })
expect(result.current.canCapture).toBe(false)
expect(() => result.current.persistCapturedPhoto(frame(...), 'capture')).toThrow('Camera capture is not available')
...
useDraftStartupStore.setState({ phase: 'restoring' })
expect(result.current.canCapture).toBe(false)
```

`git grep` on the branch finds no other test of `Camera capture is not available`, and the screen tests (`CameraScreen.permissionGate.model.test.tsx`) pass `canCapture: true` as a fixed value.
**Mutation missed:** deleting `&& photoSource !== 'library'` from `canCapture` and `|| usePhotoStore.getState().source === 'library'` from the persist guard. Both are ViewModel rules over real stores; the capture button would stay enabled and a burst frame in flight would be added to a library-sourced Submission.
**Fix:** restore the two assertions in the real-store hook test (they need no mocks beyond what the file has).

### MVVM-T-2 — P3: The History chooser is tested only with the hook and the map mocked, and the single-pin "no action" case is missing

**Where:** `src/features/history/screens/feralReports/__tests__/FeralReportsScreen.test.tsx:16-20`, `:102-176` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** `jest.mock('.../useFeralReports')` and `jest.mock('.../SightingsMap', () => ({ SightingsMap: jest.fn(() => null) }))`; spots are hand-built objects passed to `mapProps().onSpotPress`; caches are `{...} as unknown as SubmissionCacheFile` (no factory in `src/test-utils/`).
**Mutation missed:** `else if (action === 'view')` in `handleSpotPress` changed to `else`. A single-Sighting pin whose Sighting is an abandoned In Progress draft would then open Sighting detail for a draft with nothing to open. The test presses a pin for the resumable draft and a multi-Sighting pin, never a single pin whose draft is no longer resumable, and the card in the chooser is checked as "not a button" only through `ReportCard`.
**Fix:** after MVVM-1, cover `spotPress` as a pure function in `history.test.ts` (resume, view, none, choose, stale id). Keep the screen test for wiring. Add a cache factory to `src/test-utils/`.

### MVVM-T-3 — P3: The `status` contract between `syncEmailSubscription` and the retry policy is not tested

**Where:** `src/features/permissions/lib/__tests__/syncEmailSubscription.test.ts:51-54`; `src/features/permissions/hooks/__tests__/saveEmailOptIn.test.ts:8-11`, `:79-93` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** `saveEmailOptIn.test.ts` mocks `syncEmailSubscription` (the module around `fetch`) and builds its own `Object.assign(new Error('HTTP 400'), { status: 400 })`. `syncEmailSubscription.test.ts` only asserts `rejects.toThrow('502')`, never that `status` is attached, and never that `freshToken` reaches `getToken(true)` (that is only checked at the end of `flow.communications`).
**Mutation missed:** removing `Object.assign(error, { status: response.status })`. A permanent 400 is then retried while online and still passes every unit test; `flow.communications` waits only until `synced` first equals the expected array.
**Fix:** drive `saveEmailOptIn` through MSW (as testing.md requires for `fetch`) with a 400 handler and assert exactly one request. Add a `status` assertion to the lib test. Also add a case for MVVM-2: a failed runtime retry must not open a dialog.

### MVVM-T-4 — P3: `useCameraCapture.controls.test.ts` is named for another hook and mocks unrelated modules

**Where:** `src/features/camera-control/hooks/__tests__/useCameraCapture.controls.test.ts:1-28` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** the file imports and exercises `useCapturedPhotoWorkflow` but is named for `useCameraCapture`; it mocks `liveFix`, `removePhotoFromDraft`, `draftUploads`, `gallerySavePermission`, `CameraThumb` and `FlashList` for two state-cycle tests that touch none of them.
**Fix:** rename to `useCapturedPhotoWorkflow.controls.test.ts` (or fold into `useCapturedPhotoWorkflow.test.tsx`, which already sets up the stores) and drop the unused mocks.

## Handoffs

- `logic`: `src/features/permissions/hooks/saveEmailOptIn.ts:56` — a failed background retry opens a dialog (see MVVM-2); the retry cadence (every foreground while owed) is a logic question.
- `logic`: `src/features/auth/hooks/useChangeEmail.ts:44-46` — the "Verification sent to ..." state (`sent`) is hook-local, so leaving Account and returning shows the empty field again although the link was sent and the opt-in is recorded.
- `logic`: `src/shared/ui/atoms/SegmentedControl.tsx:115-122` — `onContentSizeChange` scrolls to the selected option on every size change, not only the first layout; it can undo a user's scroll.
- `logic`: `src/features/settings/screens/settings/PrivacyScreen.tsx:79` — `void Linking.openURL(url)` has no catch for a failed open.
- `aesthetics-tokens`: `src/features/history/components/SightingsMap.tsx:95-96` — `` `${spot.catCount} cat${...}` `` is user-facing copy outside `config/text.ts`.
- `navigation-ui`: the hub uses `router.navigate(href)` (`settings/index.tsx:58`) while Account and Privacy use `router.push`; `SubmissionOrganizations.tsx:195` now pushes `/settings/privacy` straight from the organizations feature.

## Not reviewed

- Kotlin and Swift under `modules/` (no JavaScript change in the PR there); `android/`, `ios/`.
- Visual and token details of the shared UI changes (`AppButton`, `SegmentedControl`, `TextField`, `BottomButtonColumn`) beyond layer placement: no business logic was added to them. Owned by the navigation-ui and aesthetics-tokens lenses.
- Server correctness of `functions/src/export/*` (signing, TTL, lifecycle); I read the handler, ports and wiring only for layering.
- Other deleted or trimmed tests in the diff (`HomeScreen.draftNotice`, `liveFix`, `diameter`, `catColors`, `SharingSettings.glass`, functions `permissions.test.ts`) were not traced; only the camera workflow deletion fell in this lens.
- Jest, ESLint and `tsc` were not run (`node_modules` is not part of the evidence); the import-direction check is a script over `git grep` output, not ESLint.

## Docs read

- `docs/agents/code-review-protocol.md` — shared scope, evidence, severity, report format.
- `docs/agents/domain.md` — Language section and terms (first part).
- `docs/agents/testing.md` — test-review rules (MSW, real stores, `pressDialogButton`, flow docs).
- `docs/PROJECT_STRUCTURE.md` — levels, screens rule, workflows, no barrels.
- `docs/adr/0011-data-export-links.md`, `docs/adr/0012-download-my-data-tiers.md` — export design and current tier.
- `docs/implementations/2026-11-30-reorg-settings.md` — Settings split, export and deletion history, intended layer split.
- `docs/reviews/2026-11-24-code-audit-mvvm.md` — prior MVVM audit (MVVM-9 re-reported as MVVM-3; no fix note `docs/implementations/*-fix-audit-mvvm.md` exists).
