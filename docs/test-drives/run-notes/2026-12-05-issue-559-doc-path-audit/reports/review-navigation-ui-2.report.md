# Baseline: review-navigation-ui #2 (audit-review-navigation-ui)

Transcript: agent-a9d1f36136eb01298.jsonl

# Code audit — navigation-ui (NAV), Settings screens

Reviewed 2026-12-05 on `origin/reorg-settings` at `72e493d3`, read via `git show` without switching branch (I was on `doc-path-audit/2026-12-04`). I ran nothing, so every finding is `source` or `test-read`. I did not write `docs/reviews/2026-12-05-code-audit-navigation-ui.md`, because the session notes said to return findings directly.

## Summary

- 3 P2 findings, 1 P3 and 2 test findings. Back, guards and deep links are mostly sound.
- NAV-1 (P2, confirmed): "Configure shared fields in Settings" on Submission Details opens the Settings hub, not Privacy and Data, where the sharing form now lives. A test locks in the stale target.
- NAV-2 (P2, confirmed): Back from Privacy and Data silently drops unsaved edits in the Organization sharing card. On main the tab stayed mounted, so this is new with the reorg.
- NAV-3 (P2, plausible): the hub rows, "Manage Memberships" and "Data Usage Agreement" use a bare `router.push`, so a double tap stacks duplicate pages.
- Test gaps: the account-deletion flow test mocks `expo-router` entirely, and the Back test uses a stub for the Submission Details link.
- Held up:
  - The Settings pages have no guard of their own, but they sit behind the tab layout's entry gate. `+native-intent.ts` returns `/` for every OS link, so no link reaches a Settings page, and I found no redirect loop.
  - `backBehavior="history"` is correct, and Android Back from the hub returns to the previous screen.
  - The deletion dialogs are `Modal`s, and Back is blocked while a deletion runs.
  - Hub rows are 48dp.

## Findings

### NAV-1 — P2: "Configure shared fields in Settings" lands on the hub

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:195` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
<TextButton onPress={() => router.push('/(home-tabs)/settings')}>
  {copy.configureFields}
```

`SharingSettings`, with its Save button, now renders only in `PrivacyScreen.tsx:104-109`. The implementation note (`docs/implementations/2026-11-30-reorg-settings.md:179`) calls this link the only way into Settings from a Sighting in progress.
**Human path:**

1. A signed-in user with organizations on opens Submission Details and picks an organization.
2. They tap "Configure shared fields in Settings".
3. They see the three-row hub, not the fields.
4. They must guess "Privacy and Data", then press Back twice to return.
   **Fix:** push `/settings/privacy` instead. That also avoids mounting a second `(home-tabs)` instance, with its own entry-gate effect, over the submission stack. Update the `flow.settingsBack` assertion.

### NAV-2 — P2: Back from Privacy and Data drops unsaved sharing edits

**Where:** `src/features/organizations/sharing/components/SharingSettings.tsx:46`, `const [draft, setDraft] = useState(saved)`, with the Save button at lines 57-63 · **Basis:** source · **Confidence:** confirmed
**Evidence:** `PrivacyScreen` is now a pushed page. Back, whether the header, the iOS swipe or Android Back, unmounts it and `draft` goes with it. There is no `beforeRemove` or `usePreventRemove`, and no prompt. The only Back handler in the settings code is the data-agreement one.
**Human path:**

1. Privacy and Data, with organizations on and signed in.
2. The user toggles shared fields.
3. They press Back without tapping Save.
4. They reopen the page and the edits are gone.
   **Fix:** save each change as it is made, as Preferences does, or block removal with a discard confirmation through the shared `AlertHost`.

### NAV-3 — P2 (plausible): double tap stacks duplicate pushed pages

**Where:** `src/features/settings/screens/settings/index.tsx:58` (`router.push(href)`); the same pattern at `AccountScreen.tsx:174` and `PrivacyScreen.tsx:64` · **Basis:** source · **Confidence:** plausible
**Evidence:** the rows are a raw `Pressable` with no in-flight guard, and the repo has no push-dedupe helper. `usePhotoEntrypoints.ts:35` uses `router.navigate('/camera')`.
**Human path:**

1. The user double-taps Account on the hub.
2. The stack becomes tabs, Account, Account.
3. Each copy has its own `useAccountDeletion` and dialog state.
4. Back needs two presses.
   **Fix:** use `router.navigate` for these pushes, as the camera entry does.

### NAV-4 — P3 (plausible): keyboard padding under the stack header on iOS

**Where:** `src/features/settings/screens/settings/SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible
**Evidence:** `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>` has no `keyboardVerticalOffset`, yet pushed pages sit under a stack header. The email field is high on the Account page, so any impact is small. Android needs a device check.
**Fix:** pass the header height as `keyboardVerticalOffset` on pushed pages.

## Test findings

### NAV-T-1 — Navigation asserted only through a mocked router; the real stack is never exercised

**Where:** `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx:57-66` and `:149` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:**

```
jest.mock('expo-router', () => ({ router: { ..., canDismiss: () => false, dismissAll: jest.fn() } }))
await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/intro-flow'))
```

- **Realistic mutation it misses:** `startOver`'s `dismissAll` branch is never taken, and the tab layout's entry gate is not mounted.
- **Real sequence in the app:**
  - `wipeDeviceData` resets consent.
  - `signOut` follows.
  - The still-mounted tab layout's `useEntryGate` fires its own `router.replace` while Account, which owns the running hook, sits on top.
- **Race (plausible):** the gate's `replace` and `startOver` compete. I could not trace the order statically.
  **Fix:** add a `renderRouter` flow with the real gate, starting at `/settings/account`. It should assert the user ends on intro-flow and cannot Back into Settings.

### NAV-T-2 — `flow.settingsBack` cannot catch NAV-1

**Where:** `src/features/settings/screens/settings/__tests__/flow.settingsBack.test.tsx:65-72` and `:91-102` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:**

- The `submission/index` route is a stub whose own `router.push('/(home-tabs)/settings')` is hard-coded in the test. The real `SubmissionOrganizations` link is never rendered.
- The test asserts `toHavePathname('/settings')`, so it locks in the hub target. Changing the real link to `/settings/privacy` leaves it green.
- Back is covered only from the Account page.
  **Fix:** render the real `SubmissionOrganizations` link in this flow and assert it lands on Privacy and Data.

## Handoffs

- `review-logic`: `src/features/auth/hooks/useEntryGate.ts:42-59` against `src/shared/lib/navigation.ts:19-22`. After account deletion the gate's `replace` and `startOver` can both fire (see NAV-T-1).
- `review-mvvm`: `DeletionIdentityStep.tsx:38` builds a second `usePasswordReset()` next to the one in `AccountScreen`. This is a duplicate hook instance.

## Not reviewed

- Organizations pages, beyond the push from Account.
- Account-deletion server logic.
- Aesthetics and tokens.
- Behavior on a device or emulator. I ran no tests, and I did not use `node_modules`.

## Memory note for the main session

The branch exists only on the remote, as `origin/reorg-settings`. The local checkout was `doc-path-audit/2026-12-04`. Nothing in memory bore on this task, so no fact here came from it.

## WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format, evidence rules and lens ID; it helped.
- WHY git branch and find src/app settings: the task named branch `reorg-settings`, so I checked which branch I was on and which settings routes exist. It showed I was on `doc-path-audit/2026-12-04`, not `reorg-settings`.
- WHY docs/agents/ui-ux/**/*.md: the lens profile says to read current-state and decision-records for reviewed screens. The glob listed them, but I did not need their content; the implementation note was more useful.
- WHY git branch -a, ls-remote and log: the local checkout lacked `reorg-settings`, so I looked for it on the remote. It helped.
- WHY git diff --stat and ls-tree: I needed the changed files and route files on the branch. It helped.
- WHY the route files, `SettingsPage`, `index.tsx`, `_layout.tsx`, `+native-intent.ts`: the task asked for Back, guards and deep links from each page. It helped.
- WHY AccountScreen, PrivacyScreen, PreferencesScreen, useEntryGate: the route files only re-export these screens, and Back, guard and deep-link behavior sits in them. It helped.
- WHY the account-deletion, user-data-deletion and user-data-export hooks, `data-agreement.tsx` and the Back flow tests: the pages call these. I needed to see what they do to the stack after delete, sign-out or export. `dataAgreement.tsx` did not exist at that path; the real file is `dataAgreement/index.tsx`.
- WHY startOver, `dataAgreement/index.tsx`, `useDataAgreementDecline`, `flow.dataAgreementBack.test.tsx`: `startOver` ends account deletion, and the agreement screen is pushed from Privacy. It helped.
- WHY the grep for `router.` and `useBackHandler` in settings and shared UI, `index.styles.ts`, `AccountDeletionDialogs`: I wanted to know where navigation and Back are wired, and to check the 48dp targets. It helped.
- WHY `DialogShell` and `DeletionIdentityStep`: the dialogs pass `onRequestClose`, so I needed to see whether Back is handled while they are open or deleting. It helped.
- WHY the grep for push patterns, sign-out and `backBehavior`, plus the main-versus-branch settings comparison: I was checking for a push guard and for dropped actions. It helped.
- WHY `accountDeletion.ts` and `flow.accountDeletion.test.tsx`: `completeAccountDeletion` signs out while Account is pushed over the tabs. It helped.
- WHY `SubmissionOrganizations.tsx` and the implementation note: the settings link still pointed at the hub. It helped.
- WHY `SharingSettings.tsx`, the native-intent test grep and `testing.md`: I was confirming the draft form and checking test guidance. The `testing.md` grep returned nothing on `BackHandler`.
