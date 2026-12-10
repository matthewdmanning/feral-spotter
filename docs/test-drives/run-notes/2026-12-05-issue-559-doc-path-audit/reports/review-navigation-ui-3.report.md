# Baseline: review-navigation-ui #3 (audit-review-navigation-ui)

Transcript: agent-aa5a13add6fa13e0c.jsonl

# Code audit, NAV lens: Settings screens on `reorg-settings`

I did not write `docs/reviews/2026-12-05-code-audit-navigation-ui.md`. The task's own note says not to write report files, and that overrides the protocol's file step. The full report is below.

**What I reviewed.** The local checkout was on `doc-path-audit/2026-12-04`, and no local `reorg-settings` branch exists. I read `origin/reorg-settings` (`72e493d3`) through `git show` and `git grep` only. I didn't switch branches, run tests, or touch `node_modules`, so every finding is `source` or `test-read`. Nothing is `ran`.

**Scope.** I read these files:

- the routes `src/app/settings/{account,privacy,preferences}.tsx`
- the hub (`index.tsx`), `SettingsPage.tsx`, and the three page screens
- `src/app/_layout.tsx`, `src/app/(home-tabs)/_layout.tsx`, `src/app/+native-intent.ts`, `useEntryGate.ts`
- `navigation.ts` (`startOver`), `useAccountDeletion.ts`, `AccountDeletionRuntime.tsx`
- `DialogShell`, the Settings dialogs, and the Settings flow tests
- `ui-ux-standards.md` and the implementation note

## Summary

- Counts: P1 0, P2 2 (1 source finding, 1 test finding), P3 5 (4 source findings, 1 docs drift), plus one more test gap (T-3).
- Back from the hub and from the pages looks correct. Dialogs inside the pages handle Back properly. `+native-intent.ts` sends every deep link to `/`, so no Settings page can be opened by link and skip the entry gate.
- There are no route params on any Settings page, so there is nothing to validate.
- The main risks are duplicate pages from a double tap, and a test that cannot catch the stack-clearing regression the app has had before (#453).
- Minor items: a blank Back after auth loss, iOS keyboard offset under the header, and bottom inset on the pushed pages.

## Findings

### NAV-1 — P2: A double tap on a hub row stacks the page twice

**Where:** `src/features/settings/screens/settings/index.tsx:56-59` · **Basis:** source · **Confidence:** plausible (needs a device check)

```tsx
onPress={() => {
  selectionHaptic()
  router.push(href)
}}
```

The same pattern appears at `AccountScreen.tsx:174` (`router.push('/organizations')`) and `PrivacyScreen.tsx:64` (`router.push('/data-agreement')`). `push` always adds a screen. The app already uses `router.navigate('/camera')` in `src/workflows/photo-entry/hooks/usePhotoEntrypoints.ts:35`, but this hub does not.

**Human path:** Open the Settings tab and double tap Account within about 200 ms. Two Account pages stack, so Back shows Account again and the user needs two Backs to reach the hub. A double tap in that window is normal on a slow device, not a machine-speed race.

**Fix:** Use `router.navigate(href)` in the hub and the two page links, as `usePhotoEntrypoints` does. Add a flow test that presses a row twice and then Back once.

### NAV-2 — P3: Losing sign-in while on a Settings page can leave a blank screen under Back

**Where:** `src/features/auth/hooks/useEntryGate.ts:45-47` and `src/app/(home-tabs)/_layout.tsx:46` · **Basis:** source · **Confidence:** plausible

```ts
} else if (uid === null) {
  router.replace('/sign-in')
```

- Settings pages now sit above `(home-tabs)` in the root stack.
- The tab layout stays mounted and returns `null` while the gate is closed, so its effect still fires.
- `replace` swaps the focused Settings page, leaving `[(home-tabs) (blank), sign-in]`.
- `SignInScreen` registers no `useBackHandler`. Intro-flow does, so the intro case is safe.

**Human path:** Signed in on Account, then the session ends (account disabled or deleted elsewhere, token revoked). The user lands on Sign-in and presses Android Back. They get an empty background instead of leaving the app.

**Why only P3:** It needs an async service change. Sighting and Organization pages already behave this way. The branch only adds Settings to that group, where Settings used to be a tab that `replace` swapped out whole.

**Fix:** Call `startOver('/sign-in')` from `src/shared/lib/navigation.ts` in the gate, or add a Back handler to Sign-in.

### NAV-3 — P3: iOS keyboard offset missing under the stack header

**Where:** `SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible (needs an iOS device)

```tsx
<KeyboardAvoidingView
  style={styles.root}
  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
>
```

- The pushed pages now sit under a native header, but this view sets no `keyboardVerticalOffset`.
- The hub had no header and no input, so this was safe before.
- `sign-in/index.tsx` sets `keyboardVerticalOffset={0}` because it has no header.

**Human path:** On iOS, open Account for an account with no email, then tap the Email field. If the padding comes up short by the header height, the field and its Add button can sit partly under the keyboard.

**Fix:** Pass `useHeaderHeight()` as the offset when the page is pushed. Check on a device first.

### NAV-4 — P3: Pushed pages do not add the bottom safe-area inset

**Where:** `src/features/settings/screens/settings/index.styles.ts:20-26` · **Basis:** source · **Confidence:** plausible

`inner` has `paddingBottom: theme.spacing.xxl` (48) and no `rt.insets.bottom`. Compare `sightingDetail/index.styles.ts:16` (`rt.insets.bottom + theme.spacing.xxl`) and the Organizations pages.

**Human path:** On Android with 3-button navigation, open Account or Privacy and scroll to the end. The last card, Delete My Account or Your Data, can end flush against the system bar.

**Fix:** Add `rt.insets.bottom` to `inner` for the pushed (non-tab) variant.

### NAV-5 — P3: The hub rows are a raw `Pressable` with no shared row control

**Where:** `index.tsx:55-73` · **Basis:** source

`src/shared/ui/` has no row or link-row component. The hub builds its own, and it is the only place that does. The 48dp target is correct (`linkRow.minHeight = controlHeight.touchTarget`). A shared `LinkRow` would keep the hub consistent with `ToggleRow`. It is optional.

### NAV-6 — P3: The UI docs still describe the old single Settings screen

`docs/agents/ui-ux/current-state/*.md` and `decision-records/{account-deletion,user-data-deletion,sign-in-method}.md` still list `settings/index.tsx` under `governs:`. They also still say:

- "Your Data" sits "just above the Account card" (`user-data-deletion.md:17`)
- "Delete Account" is "the last card in Settings" (`account-deletion.md:22`)

The implementation note already lists this as a follow-up that needs user confirmation. Per `using-design-decisions.md`, current-state beats other docs, so this is an open question for you, not a verdict.

## Test findings

### NAV-T-1 — P2: `flow.accountDeletion` can't catch a regression to a plain `replace`

**Where:** `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx:57-66` and `:149` · **Basis:** test-read · **Confidence:** confirmed

```ts
jest.mock('expo-router', () => ({ router: { ..., replace: (href) => mockReplace(href), canDismiss: () => false, dismissAll: jest.fn() } }))
await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/intro-flow'))
```

- It only proves that something called a mocked `replace`.
- With `canDismiss` fixed to `false`, the `dismissAll()` branch of `startOver` (`navigation.ts:19-22`) never runs.
- In the app, the stack is now `[tabs, settings/account]`, so `canDismiss()` is true when deletion finishes.
- A change to plain `router.replace('/intro-flow')` would leave the tabs and the Account page under Intro. This is the #453 class of bug. The test would still pass.

**Fix:** Render with `renderRouter` over `[(home-tabs)/settings, settings/account, intro-flow]`, as `flow.settingsBack` does. After a successful deletion, assert `toHavePathname('/intro-flow')` and that Back does not return to Settings.

### NAV-T-2 — P3: Back and gate coverage is partial

- `flow.settingsBack.test.tsx` stubs `useEntryGate` to `true` (line 28) and covers only the Account page. Settings plus the gate is untested, so NAV-2 would not be caught.
- Privacy and Preferences have no Back test. They share the frame, so the risk is low.
- The test drives Back through the mocked `BackHandler` only, not the header Back button.

### NAV-T-3 — P3: No test for `+native-intent.ts`

`+native-intent.ts` is the only guard keeping links away from Settings and Submission pages. Nothing under `src` imports or tests `redirectSystemPath`. A change to `return _intent.path` would let `feralspotter://settings/account` skip the consent and sign-in gate and nothing would fail. A one-line test that every input returns `/` would cover it.

## Checked and fine

- **Hub Back (Android):** `backBehavior="history"` plus root-stack pages gives Back from page to hub, then to the previous screen. `flow.settingsBack` covers this with the real router.
- **Dialog Back:** Back inside a Settings dialog goes to `onRequestClose`. It is a no-op while deleting or switching provider (`DeletionIdentityStep.tsx:42,51`, `ProviderSwitchDialog.tsx:38`) and closes the dialog otherwise. Back cannot pop the page mid-deletion.
- **Deletion exit:** `startOver('/intro-flow')` clears the stack in the real app. The resumed-deletion path ends at the gate's `replace('/intro-flow')`, and Intro handles Back itself (`intro-flow/index.tsx:15-21`).
- **Deep links:** All paths map to `/`. The Settings pages need no params. Organizations routes are behind `Stack.Protected`.
- **Layout state:** The unsaved email draft is lost on Back, but nothing was saved, so I did not flag it. The hub rows meet 48dp.

## Handoffs

- `review-logic`: `useProviderSwitch` double-refresh finding is already noted in the implementation note at line 150 (not re-reviewed here).
- `review-aesthetics-tokens`: the hub's `CaretRightIcon`/icon token use and the "Account" card title repeating the page title (noted in the implementation note).

## Not reviewed

- `SharingSettings`, `OrganizationPermissions` and the organizations routes beyond their entry links.
- Native code, web, screen readers and external keyboards (out of scope).
- The `useProviderSwitch` and `usePasswordReset` internals.
- No test run, and no device or emulator.

## Memory

Nothing worth saving. The repo had no local `reorg-settings`, only `origin/reorg-settings`, but that is task-specific.

## WHY lines (doc-path audit)

- WHY code-review-protocol.md: the task prompt said to read it first and follow it exactly. It helped: it gave the lens list, evidence rules, severity scale and report format.
- WHY src/app/**/_ettings_/**: the task named the Settings screens, so I looked for the route files. It matched nothing because the folder is lowercase `settings`, and the glob was the wrong shape.
- WHY docs/agents/ui-ux/**/*.md: my lens profile says to read current-state and decision-records. It helped: it listed the governing docs.
- WHY git ls-tree and git diff on origin/reorg-settings: the local branch `reorg-settings` does not exist, so I used the remote ref read-only. It helped: it listed every Settings file and showed the diff size.
- WHY git show of the route files, hub, `SettingsPage`, root and tab layouts, and `+native-intent.ts`: these are the entry points for Back, guards and deep links. It helped, and it showed there is no `src/app/settings/_layout.tsx`.
- WHY the Account, Privacy and Preferences screens, `useEntryGate` and the implementation note: they show the destructive actions and what the gate does while a page sits above the tabs. It helped.
- WHY the grep for `router.*`, `BackHandler` and `signOut`: it finds every navigation call and Back handler. It helped, since only the gate and `startOver` navigate on auth loss.
- WHY `useBackHandler.ts`, the sign-in screen and the flow tests (`settingsBack`, `accountDeletion`, `settingsHub`): they show which Back behaviour is tested. It helped, and it exposed the mocked `canDismiss`.
- WHY the grep for `intro-flow` and `consentFlow.ts`: no deletion code calls `router.replace` directly, so I looked for who does. It helped: the caller is `startOver` in `useAccountDeletion.ts:77`.
- WHY `navigation.ts` and `accountDeletion.ts`: they show the stack-clearing helper and the wipe path. It helped.
- WHY `index.styles.ts` and the `stackScreenOptions` lookup: they decide safe-area and header handling. The first attempt at `stackScreenOptions.ts` failed because the real file is `.tsx`, and then it helped.
- WHY the grep over the UI docs: the lens says to check the current-state and decision-record files for the screens. It helped, and it showed the docs drift in NAV-6.
- WHY `stackScreenOptions.tsx`, `AccountDeletionRuntime.tsx` and the standards headings: they cover the header, the resumed-deletion exit and the rules I judged against. It helped.
- WHY `DialogShell.tsx`, `AccountDeletionDialogs.tsx` and the intro-flow and data-agreement Back handlers: Back inside a Modal goes to `onRequestClose`. It helped.
- WHY `DeletionIdentityStep.tsx` and the top of `useAccountDeletion.ts`: they show what Back does during the deleting step. It helped.
- WHY the shared-UI listing and the inset and spacing greps: they check for a shared row control and compare bottom-inset use with sibling pages. It helped.
- WHY the "Human reachability" and "Supported platforms" sections of the standards: they set what counts as a reachable path and what is out of scope. It helped.
- WHY the final `onRequestClose` and native-intent greps: they confirm the dialog Back wiring and that nothing tests the deep-link redirect. It helped.
