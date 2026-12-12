# Code audit — navigation and UI components (PR #566)

Reviewed 2026-12-12 on `chore-merge-settings-ui-camera` at `9227619`. Scope: `git diff origin/main...origin/chore-merge-settings-ui-camera -- src functions/src modules` (146 files), read through `git show origin/chore-merge-settings-ui-camera:<path>`. Lens ID: `NAV`. Basis is source and test reading only. No tests were run and no device was driven. `functions/src` and `modules` hold nothing in this lens.

## Summary

- 0 P1, 2 P2, 4 P3 (batched), 5 test findings. No path found that deletes data without a specific warning and a confirm tap.
- Most of the prior Settings audit (2026-11-30) is fixed. The hub uses `router.navigate` (NAV-3). Pushed pages get a bottom inset (NAV-5). Delete My Data calls `goHome()` (NAV-1). The sharing shortcut points at `/settings/privacy`. Email sync is serialized, retried once, and a failed revocation shows an error (NAV-2). The folder picker is gone (NAV-4). Settings Back is covered by a real-router test.
- Top risk: `SegmentedControl singleRow` turns into a horizontal scroller at any font scale above 1.0. The third Capture Priority option sits off-screen with no cue (NAV-1). It is flag-gated (`experimentalCamera`, Android and iOS).
- A History map pin for a single abandoned In Progress Sighting does nothing when tapped, and the pin chooser lists dead cards for such rows (NAV-2). The old code opened the Sighting.
- Delete My Data leaves Privacy and Data for Home on every success, even with no draft, and no design record says so (NAV-3).
- Tests: the new Back test uses a stale target (`/(home-tabs)/settings`) rather than the shipped `/settings/privacy`. The deletion and pin tests assert mocked `router` calls only. No test asserts the Download My Data busy state or a double tap.

## Findings

### NAV-1 — P2: A one-row segmented control becomes a horizontal scroller at any font scale above 1.0, hiding options

**Where:** `src/shared/ui/atoms/SegmentedControl.tsx:88-91, 112-128`, `src/features/settings/screens/settings/PreferencesScreen.tsx:124-137` · **Basis:** source · **Confidence:** plausible (arithmetic from tokens; not driven)
**Evidence:**

```tsx
minWidth: singleRow && fontScale > 1 ? optionWidth : undefined,
...
return singleRow ? (<ScrollView horizontal ...>{row}</ScrollView>) : (row)
```

`optionWidth = min(track, controlWidth.choice (112) × fontScale)`. On a 360dp phone the card track is about 285dp, and three options need 3 × 112 × fontScale. At 1.1× that is about 370dp, which is wider than the track. At 2.0× it is 672dp (the new reflow test asserts exactly 672). The `scrollTo` runs only on content-size change and shows the saved choice. The other two options are cut at the edge, with no scroll hint.
The multi-row `SegmentedControl` wraps instead. `ButtonRow` stacks at `BUTTON_ROW_STACK_FONT_SCALE`. `ui-ux-standards.md` asks for reflow and for essential actions to stay visible or reachable.
**Human path:** `experimentalCamera` on, Android or iOS. Settings tab, Preferences, Photos card, Capture Priority. The OS font size is a little above default, such as 110%. Only about two of Speed, Balanced and Quality show. With "Balanced" saved, "Speed" and "Quality" are both clipped. The user must know to swipe sideways.
**Fix:** reuse the stacking rule from `ButtonRow`. Wrap or stack the options at the same font-scale threshold, from `src/shared/config/constants.ts`. Drop the horizontal `ScrollView`.

### NAV-2 — P2: A map pin for one abandoned In Progress Sighting does nothing, and the pin chooser lists dead cards

**Where:** `src/features/history/screens/feralReports/index.tsx:45-59, 79-104`, `src/features/history/lib/history.ts:99-107, 148-154` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```tsx
const action = sightingCardAction(cache, resumableId)
if (action === 'resume') router.navigate('/submission/create')
else if (action === 'view') router.push({ pathname: '/sighting/[id]', ... })
```

`sightingCardAction` returns `null` for any In Progress row that is not the one Home would resume. `groupSightingsBySpot` takes every cache with coordinates, so such a row still gets a pin. The old handler pushed `/sighting/[id]` for `sightingIds[0]` whatever its status. The new one returns silently. With two or more rows at one spot, the chooser opens, and an abandoned row shows as a plain card with no press (`ReportCard` returns the bare card when `action` is null).
**Human path:** Sightings tab. The history has an older In Progress Sighting with a location, which is not the resumable draft. Tap its pin: nothing happens, with no feedback. Or tap a pin shared with a sent Sighting. The chooser shows two cards, one of them dead, plus Cancel.
**Fix:** leave abandoned rows off the pins (filter in `groupSightingsBySpot`, or at the call in `useFeralReports`). Or give the pin an action. Do not render a tappable pin with no outcome.

### NAV-3 — P3: Delete My Data always sends the user to Home, even with no draft

**Where:** `src/workflows/user-data-deletion/hooks/useUserDataDeletion.ts:139-167` · **Basis:** source · **Confidence:** confirmed (stack result not driven)
**Evidence:**

```ts
draftDiscarded = await discardDraft()   // true unless a send runs, draft or not
...
if (draftDiscarded) goHome()            // router.dismissTo('/')
```

`discardDraft` returns `true` whenever no send is running. It does not report whether a draft existed. So `goHome()` runs on every successful deletion.
**Human path:** Settings tab, Privacy and Data, Delete My Data, confirm. No draft exists. The Privacy page is popped and the user lands on Home, and "Data deleted" shows there. When Settings was opened over a live Submission (sharing shortcut), going Home is right. It fixes the old stale-draft stack. In the plain case it moves the user off the page for no reason. `docs/agents/ui-ux/decision-records/user-data-deletion.md` says nothing about leaving the page.
**Fix:** call `goHome()` only when a draft or Submission screens exist (read `usePhotoStore`/draft state before the discard). Or record the leave-to-Home decision in the design record. Needs a human decision.

## P3 (batched)

- `AccountScreen.tsx:166` (`router.push('/organizations')`) and `PrivacyScreen.tsx:64` (`router.push('/data-agreement')`): **prior finding, still unfixed in these two links.** The hub rows now use `navigate`. A double tap on either link stacks two copies, and Back shows the same page again.
- `PrivacyScreen.tsx:79`: **prior finding, still unfixed.** `void Linking.openURL(url)` has no catch. If the OS has no handler, it is an unhandled rejection and the user sees nothing. Flag-gated (`publishedPolicies: false`).
- `AppButton.styles.ts:83`: the new `spinner` is absolute at `end: spacing.xs` (4dp) over a 20dp indicator. With the default 24dp side padding the label ends where the spinner starts. A wrapped label at the 2.0× ceiling touches it. `size="compact"` (12dp padding) would overlap the label's end. No compact button passes `loading` today. Reserve end padding while loading, or keep the spinner out of compact.
- `settings/index.tsx:55-73`: the hub link rows are raw `Pressable` + `Text`, with their own row styles. `TextButton` covers a link row with an icon (`icon` prop). Aesthetic reuse only; the touch target is met (`minHeight: touchTarget`).

## Test findings

### NAV-T-1 — Coverage gap and stale target: `flow.settingsBack.test.tsx:63-72, 91-102`

The "Submission Details" route opens `router.push('/(home-tabs)/settings')`, which the code no longer does. `SubmissionOrganizations.tsx:195` now pushes `/settings/privacy`, a pushed page with its own header Back. The test would pass if that shortcut or `settings/privacy` were removed. No real-router test covers Submission Details, Configure shared fields, Privacy and Data, Back, nor the case where Delete My Data from there pops the stack. The header comment still describes the hub path. Point the stand-in at `/settings/privacy`. Add a case that taps the real `SubmissionOrganizations` link, or mounts the app's `submission` route.

### NAV-T-2 — Misses regressions: `flow.userDataDeletion.test.tsx:73-80, 224` (prior NAV-T-5, still open)

The router is mocked and the stack is never read. `expect(router.dismissTo).toHaveBeenCalledWith('/')` only proves a call. It would not catch the NAV-3 over-navigation (the test seeds a draft row but no draft store state, so "no draft" and "draft" give the same result). There is also no check that Back from the deleting dialog is inert in a real navigator. Use `renderRouter` with a Privacy route over a stand-in Submission route, once with a draft and once without.

### NAV-T-3 — Coverage gap: `FeralReportsScreen.test.tsx:118-176`

The test mocks `useFeralReports`, `SightingsMap` and `expo-router`, and drives `onSpotPress` by hand. It covers the resumable draft pin and the chooser. It does not cover a single abandoned In Progress pin (NAV-2), a stale `selectedSpot` after a refresh, or Cancel and Back closing the chooser. The file has no `flow.` prefix and no plain-language block.

### NAV-T-4 — Coverage gap: `flow.userDataExport.test.tsx`

The doc block lists "Waiting: the button is busy" as a state. No test asserts it. The only `not.toBeBusy()` check runs after a failure. A double tap, which should send one request (`running` ref), is also untested. Dropping `loading={dataExport.exporting}` from `PrivacyScreen` would pass every case.

### NAV-T-5 — Never fails or weak: `SegmentedControl.reflow.test.tsx:42-100`, `settingsPages.saveScope.test.tsx`

The reflow test pins style numbers (`minWidth >= 224`) and calls `onContentSizeChange` by hand, then labels itself "renderer evidence only". It cannot catch NAV-1 (options clipped off-screen). A mutation that makes the track too narrow still passes. `settingsPages.saveScope.test.tsx` is a set of per-case `it()` checks with no `flow.` prefix and no plain-language block, as `testing.md` requires for journeys (the prior NAV-T-4 dead assertions are gone). It mocks `expo-router` only to satisfy imports.

## Handoffs

- `review-logic`: Download My Data and Delete My Data can both run, since only Download's own button is disabled while it waits (up to 60 s). `PrivacyScreen.tsx:118-130`. A copy requested mid-deletion may include or miss data.
- `review-logic`: `useUserDataExport.ts:25-26` ends the busy state once `Linking.openURL` resolves. The app gives no confirmation that a download started.
- `review-aesthetics-tokens`: `ReportCard.styles.ts` `plainCard` (`borderWidth.control`, `borderStrong`) inside a raised dialog. `index.styles.ts` hub link row styles.
- `review-duplication`: `PROVIDER_NAMES` is declared in `AccountScreen.tsx:27-31` (prior handoff, still open).

## Not reviewed

- Device behavior: keyboard cover, glass, 2.0× text, both themes, native-tab insets, `dismissTo('/')` landing tab. None driven. NAV-1 and NAV-3 are from tokens and expo-router semantics.
- Dialog internals (`AlertHost`, `DialogShell` header role), `SharingSettings` and `OrganizationPermissions` internals, `functions/src/export` and erasure (backend lens).
- Camera, annotate, auth and permissions changes in the diff beyond what the Settings screens call.
- Jest was not run; no pass or fail claim is made.

## Docs read

- `docs/agents/code-review-protocol.md` — protocol, lens table, report format.
- `docs/agents/domain.md` — Language section (Submission, Sighting, Map picker, Consent).
- `docs/agents/testing.md` — test-review rules, flow test format, dialog and mock rules.
- `docs/PROJECT_STRUCTURE.md` — layout and dependency levels.
- `docs/agents/ui-ux-standards.md` — placement, padding, font scaling, reachability, supported platforms.
- `docs/agents/ui-ux/decision-records/user-data-deletion.md` — Delete My Data design (silent on where the user lands).
- `docs/implementations/2026-11-30-reorg-settings.md` — Settings split, hub design and known follow-ups.
- `docs/reviews/2026-11-30-code-audit-navigation-ui-settings.md` — prior audit, checked finding by finding.
- `docs/adr/` — listed; ADR-0011 and 0012 (data export) named in the code, not in this lens.
- `docs/references/mobile-ux-layout-best-practices.md` — not opened; `ui-ux-standards.md` settled each tradeoff.
