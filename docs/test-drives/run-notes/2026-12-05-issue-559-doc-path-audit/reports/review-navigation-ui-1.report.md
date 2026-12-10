# Baseline: review-navigation-ui #1 (audit-review-navigation-ui)

Transcript: agent-a27fd703008602269.jsonl

# Code audit, NAV lens: Settings screens on `origin/reorg-settings`

Reviewed 2026-12-04 at `72e493d3` (branch tip). The branch was not checked out, as the audit rules forbid switching. I read it with `git show` and `git grep` on `origin/reorg-settings`.

I did not write `docs/reviews/…-code-audit-navigation-ui.md`: the run notes say to return findings directly, so no report file exists.

## Summary

- Back, guards and deep links are sound. Settings pages are pushed above the tabs and skipped by the tab history. Every deep link lands on Home, and account deletion clears the whole stack.
- 0 P1, 3 P2 findings, 2 P3 findings, 3 test findings.
- P2: the hub rows use `router.push`, so a double tap can stack two copies of a page.
- P2: "Configure shared fields in Settings" opens the hub, but those fields now live on the Privacy page.
- P2: `SettingsPage` has no keyboard offset under the stack header on the pushed pages.

## Checked and found sound (all `source`)

- **Deep links:** `src/app/+native-intent.ts:11-16` returns `'/'` for every path. A link cannot reach `/settings/*`, so the missing guards on those routes do not matter.
- **Gate:** the entry gate lives in `(home-tabs)/_layout.tsx:40,46` and renders no tabs until it passes. The pages are only reachable through a Settings tab row, which is behind that gate.
- **Back from the hub:** `(home-tabs)/_layout.tsx:66` sets `backBehavior="history"`. Back from the hub returns to the previous tab or screen and skips Settings pages, which sit on the root stack (`_layout.tsx:82-93`). The iOS hub has no Back control; the implementation note says this is unverified on a device.
- **Dialogs:** `DialogShell` is a native Modal, so Android Back closes the open dialog first (`AccountDeletionDialogs.tsx:25,50`). While deletion runs it is a no-op (`DeletionIdentityStep.tsx:42,51`).
- **Account deletion from a pushed page:** `useAccountDeletion.ts:136` calls `startOver('/intro-flow')`, which runs `dismissAll()` then `replace` (`shared/lib/navigation.ts:19-22`). The stack is cleared, so Back cannot reopen Account or the tabs.
- **Data Usage Agreement from Privacy:** the decline guard is inactive here. `useDataAgreementDecline.ts:19,33` reads `canDeny = !hasAcceptedConsent()` once and returns false after consent.
- **Hub row size:** `linkRow` has `minHeight: touchTarget` (`index.styles.ts:60-65`), so it meets the 48dp rule.

## Findings

### NAV-1 — P2: hub rows use `push`, so a double tap stacks two copies of a page

**Where:** `src/features/settings/screens/settings/index.tsx:56-59` (also `AccountScreen.tsx:174`, `PrivacyScreen.tsx:64`) · **Basis:** source · **Confidence:** plausible
**Evidence:**

```
onPress={() => { selectionHaptic(); router.push(href) }}
```

**Human path:** Settings tab, tap "Account" twice quickly before the push transition covers the hub. Two Account pages are stacked, so Back shows Account again instead of the hub. Each copy mounts its own `useAccountDeletion`, communications and provider-switch hooks. Other entries use `router.navigate` (`home/index.tsx:195`, `usePhotoEntrypoints.ts:35`).
**Fix:** use `router.navigate(href)` for the hub rows and the two in-page links, or add a short press lock.

### NAV-2 — P2: "Configure shared fields in Settings" opens the hub, not the page that holds the fields

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:195` · **Basis:** source (placement) and test-read · **Confidence:** confirmed for the stale target; plausible for the second-instance effect
**Evidence:**

```
<TextButton onPress={() => router.push('/(home-tabs)/settings')}>{copy.configureFields}
```

`SharingSettings` and `OrganizationPermissions` now render only in `PrivacyScreen.tsx:104-109`. The test asserts the link lands on the hub: `flow.settingsBack.test.tsx:97` expects `toHavePathname('/settings')`.
**Human path:** organizations enabled, open Submission Details, tap the link. The user sees a hub with three rows and must guess "Privacy and Data". The link text promises the fields.
**Second effect:** from the real root stack, this push probably mounts a second `(home-tabs)` instance. That means a second `NativeTabs` and a second `useEntryGate`, whose effect calls `syncAccountConsent` and may `router.push` a first-run step twice. The gear this replaces had the same pattern, so it is not new.
**Fix:** push `'/settings/privacy'` directly. Back still returns to Submission Details. Update the test's expected pathname.

### NAV-3 — P2: pushed Settings pages have no `keyboardVerticalOffset` under the stack header

**Where:** `SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible (iOS physical layout unverified)
**Evidence:**

```
<KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
```

`register/index.tsx:42` passes `keyboardVerticalOffset={headerHeight}` from `useHeaderHeight()` for the same header layout.
**Human path:** iOS, Settings → Account, signed in without an email, tap the Email field. With `padding` and no offset, the padding is short by roughly the header height, so the keyboard can cover the Add email button under the field.
**Fix:** use `useHeaderHeight()` in `SettingsPage` when `title === undefined` (pushed page). Pass 0 on the hub. Reuse the `register` pattern.

### NAV-4 — P3: hub and in-page navigation rows are not the shared controls

**Where:** `index.tsx:55-73` · **Basis:** source · **Confidence:** confirmed
The hub rows are raw `Pressable` with `accessibilityRole="link"`, while the pages use `TextButton`. If the hub rows are meant to stay raw, this should go in the design decision. No functional defect found.

### NAV-5 — P3: `backBehavior="history"` applies to all three tabs

**Where:** `(home-tabs)/_layout.tsx:66` · **Basis:** source · **Confidence:** confirmed
Back on any tab now returns to the previously visited tab, not Home. The implementation note records this as a known side effect. I found no flow test for a Home → Sightings → Back journey.

## Test findings

### NAV-T-1 — P2 coverage gap: account deletion never exercises the stack-clearing path

**Where:** `flow.accountDeletion.test.tsx:58-66` · **Basis:** test-read

```
jest.mock('expo-router', () => ({ router: { …, canDismiss: () => false, dismissAll: jest.fn() } }))
```

Account now sits above the tabs, so `canDismiss()` is true in the real app and `dismissAll()` is the path that runs. The test hard-codes `canDismiss` false and asserts only `replace`. It would miss a mutation that removes `dismissAll` from `startOver`, which would leave Account and the tabs under Intro.
**Fix:** add a `renderRouter` case (Settings tab → Account → delete → Back) that asserts Back cannot reach Account or the tabs.

### NAV-T-2 — P2 never-fails and wrong fixture: the Submission Details Back test is not the real flow

**Where:** `flow.settingsBack.test.tsx:28-30,65-72,91-102` · **Basis:** test-read
It stubs a flat `submission/index` page, mocks `useEntryGate`, and asserts only `toHavePathname`. It never mounts the real nested submission layout, so it would miss the second tab instance in NAV-2. It also passes while the link points at the hub, which is the NAV-2 defect.
**Fix:** after fixing NAV-2, assert the Privacy page content is visible and that Back returns to Submission Details.

### NAV-T-3 — P3 coverage gap and hand-rolled mock

- `flow.settingsHub.test.tsx` has no double-tap case for NAV-1: press a row twice, Back, expect the hub.
- `flow.settingsBack.test.tsx:33-53` hand-rolls a `BackHandler` dispatcher. I did not read `testing.md`, so I could not confirm whether the library mock (`mockPressBack`) should be used. Plausible only.

## Handoffs

- None. No colour or token issues were encountered.

## Not reviewed

- I did not read `domain.md`, `testing.md` (see NAV-T-3), `PROJECT_STRUCTURE.md` or `docs/adr/`. There is no `current-state` file for Settings; the implementation note `docs/implementations/2026-11-30-reorg-settings.md` was the only design source.
- I ran no tests and no device. `node_modules` was not checked.
- Not reviewed: the dialog bodies (`PasswordResetDialog`, `ProviderSwitchDialog`), the export hook, the organizations screens, and `src/shared/ui/**` (only `DialogShell` and the Modal behaviour). I did not check `SegmentedControl` and `TextField` for `maxFontSizeMultiplier`.

## Memory

Nothing new worth saving.

## WHY lines

WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format, evidence rules and severity scale.
WHY git branch -a / git log reorg-settings: the task named `reorg-settings`, which is not checked out. It exists only as `origin/reorg-settings`, so I read it without switching.
WHY ui-ux-standards.md headings grep and lines 40-120, 241-310: the lens profile named these sections. They set the 48dp, 2.0x ceiling, reachability and platform scope rules.
WHY git diff --stat HEAD...origin/reorg-settings and git ls-tree: scoping the Settings files and routes on the branch.
WHY src/app/_layout.tsx, (home-tabs)/_layout.tsx, settings/*.tsx, +native-intent.ts, SettingsPage.tsx, settings/index.tsx: the route tree, guards and deep links named by the task and lens.
WHY AccountScreen.tsx, PrivacyScreen.tsx, PreferencesScreen.tsx, useEntryGate.ts: each page's own navigation and where the gate lives.
WHY git grep router calls and settings links: finding inbound links to Settings; this surfaced `SubmissionOrganizations.tsx:195`.
WHY navigation.ts, SubmissionOrganizations.tsx, useAccountDeletion.ts, useUserDataDeletion.ts: stack exit after deletion and the stale link.
WHY flow.settingsBack, flow.settingsHub, submission/_layout.tsx diff: test review and gear removal.
WHY index.styles.ts, register/index.tsx, keyboard and BackHandler greps, AccountDeletionDialogs.tsx: touch target size, keyboard offset comparison, dialog Back handling.
WHY docs/implementations/2026-11-30-reorg-settings.md: the design decisions on Back and the hub, checked against the code.
WHY data-agreement.tsx and useDataAgreementDecline.ts: shared screen reached from Privacy, checked for a decline or Back trap.
WHY flow.accountDeletion.test.tsx: whether the stack-clearing path is exercised.
