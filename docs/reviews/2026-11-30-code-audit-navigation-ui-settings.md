# Code audit — navigation and UI (Settings)

Reviewed 2026-11-30 on `reorg-settings` at `5fbecf4f`. Scope: `src/app/(home-tabs)/settings.tsx`, `src/app/settings/*`, `src/features/settings/**`, `src/features/permissions/components/EmailSubscriptionRuntime.tsx`, plus the callers that open Settings (`src/app/submission/_layout.tsx`, `SubmissionOrganizations.tsx`). Basis is source and test reading only. No tests were run and no device was driven.

## Summary

- 0 P1, 5 P2, 5 P3 (P3 batched). Nothing found that deletes data without a specific warning and a confirm tap.
- Top risk: Settings is opened over a live Submission, and Delete My Data discards the draft without resetting that stack (NAV-1).
- Second risk: Email Updates Subscribe/Unsubscribe flips the UI at once and fails silently; overlapping syncs can land out of order, with no test (NAV-2).
- Hub rows use `router.push`; the rest of the app uses `router.navigate` for the same job (NAV-3).
- Download My Data treats every picker error as a cancel, and a failed write leaves an empty file while saying "Nothing was saved" (NAV-4).
- Pushed Settings pages have no bottom safe-area inset; the pinned-last danger buttons sit at the system bar (NAV-5).
- Tests: the hub test only checks a mocked `router.push`; the save-scope file asserts things that cannot fail.

## Findings

### NAV-1 — P2: Delete My Data from a Settings opened over a draft leaves the dead draft screens on the stack

**Where:** `src/workflows/user-data-deletion/hooks/useUserDataDeletion.ts:145-163`, `src/app/submission/_layout.tsx:34`, `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:195` · **Basis:** source · **Confidence:** plausible (stack result not driven)
**Evidence:**

```ts
// useUserDataDeletion.ts
if (!(await discardDraft())) { cleared = false ... }
...
close()            // no goHome(); compare confirmResetSubmission.ts:40 goHome()
```

```tsx
// submission/_layout.tsx  (the gear stays on location-picker only)
onPress={() => router.push('/settings')}
```

`discardDraft` tears down the four draft stores. Nothing resets the Submission screens under Settings. `confirmResetSubmission` calls `goHome()` for the same discard; this path does not.
**Human path:** signed-in user, photos taken. Create a Sighting, open the location picker, tap the gear. Settings opens as a second `(home-tabs)` entry over the Submission stack. Go to Privacy and Data, tap Delete My Data, confirm. "Data deleted" shows. Press Back twice. The user lands on the location picker (or Submission Details, which has Back disabled) for a draft that no longer exists. The picker has no empty-draft guard, so Confirm writes a location to nothing.
**Related:** `SubmissionOrganizations.tsx:195` sends "configure fields" to the hub (`/(home-tabs)/settings`), but sharing now lives on the Privacy page. The user needs a second tap and another tab-group entry on the stack.
**Fix:** after a successful draft discard in `useUserDataDeletion`, call `goHome()` from `src/shared/lib/navigation.ts`. Point the sharing shortcut at `/settings/privacy`.

### NAV-2 — P2: Email Updates Subscribe/Unsubscribe fails silently, and overlapping syncs can land out of order

**Where:** `src/features/permissions/hooks/saveEmailOptIn.ts:12-21`, `src/features/permissions/components/EmailSubscriptionRuntime.tsx:32-52`, `src/features/settings/screens/settings/AccountScreen.tsx:107-124` · **Basis:** source · **Confidence:** confirmed (silent failure), plausible (ordering)
**Evidence:**

```ts
store.setEmailOptIn(enabled)            // button flips now
syncEmailSubscription(enabled).then(settle).catch((err) => reportError(...))
```

The runtime retries only on address, network, foreground or restart. A server 500 while online is not retried until one of those. Each tap starts its own request, and `settleEmailSync` clears the debt when `emailOptIn === enabled` locally. A slow Subscribe request and a fast Unsubscribe request can finish in the wrong order. The server ends subscribed, local state is unsubscribed, and the debt is cleared. The runtime's `inFlight` guard covers only retries, not taps.
**Human path:** Account page, `emailUpdates` flag on, account has an address. Tap Unsubscribe on a bad connection. The button shows Subscribe and no error appears. The mailing list still holds the address. Or: tap Subscribe, then Unsubscribe quickly.
**Fix:** serialize syncs in `saveEmailOptIn` (one promise chain, last choice wins). Retry once on failure while online. Decide whether a revocation failure shows an error. `email-opt-in.md` is silent on failure, so this is an open question for a human.
**Test gap (NAV-T-2):** `flow.communications.test.tsx` covers the success path only. Nothing fails the sync or interleaves two taps.

### NAV-3 — P2: Hub rows use `router.push`, so a double tap stacks two copies of a page

**Where:** `src/features/settings/screens/settings/index.tsx:56-59` · **Basis:** source · **Confidence:** plausible
**Evidence:**

```tsx
onPress={() => { selectionHaptic(); router.push(href) }}
```

Home, Reports and the camera entry use `router.navigate` for the same job. `push` always adds an entry, and the page opens with a slide animation. A second tap during it adds another.
**Human path:** Settings tab, double-tap "Account". Back shows Account again, and a second Back reaches the hub. The same applies to the Policies and Organizations links (`PrivacyScreen.tsx:64`, `AccountScreen.tsx:174`).
**Fix:** use `router.navigate(href)`.
**Test gap (NAV-T-1):** `flow.settingsHub.test.tsx` only reads a mocked `router.push` call and checks that a route file exists. It would pass if `settings/account` were dropped from `app/_layout.tsx`. It has no Back and no double tap. Use `renderRouter` with the real layout.

### NAV-4 — P2: Download My Data hides real picker errors and can leave an empty file

**Where:** `src/features/settings/hooks/useUserDataExport.ts:38-42, 47` · **Basis:** source · **Confidence:** plausible
**Evidence:**

```ts
try { folder = await Directory.pickDirectoryAsync() } catch { return } // "Cancelled"
...
folder.createFile(fileName, 'application/json').write(text)   // inside the "Nothing was saved" catch
```

Every picker rejection is treated as a cancel, with no report and no message. A `write` that throws after `createFile` leaves an empty `.json` in the user's folder, while the dialog says "Nothing was saved". `fetchUserDataExport` has no timeout, so a stalled request keeps the spinner until the user leaves the page (the lock resets on unmount).
**Human path:** Privacy and Data, Download My Data, pick a folder the app cannot write. A write error shows "Nothing was saved" over an empty file. If the picker itself errors, nothing happens.
**Fix:** tell cancel from failure (the native cancel code; `reportError` and `showError` for the rest). Delete the file if `write` throws. Add an abort timeout as `organizations/lib/api.ts` does.
**Test gap (NAV-T-3):** the "cancelling" test rejects with `new Error('cancelled')`, so it locks in swallowing every error.

### NAV-5 — P2: Pushed Settings pages have no bottom safe-area inset

**Where:** `src/features/settings/screens/settings/index.styles.ts:20-23` · **Basis:** source · **Confidence:** plausible (not driven on a device)
**Evidence:** `inner.paddingBottom: theme.spacing.xxl` (24). Other pushed screens add `rt.insets.bottom` (`sightingDetail/index.styles.ts:16`, `ConsentChoiceScreen.styles.ts:13`). Edge-to-edge is in force on Expo 58.
**Human path:** Account or Privacy page on a phone with 3-button navigation (inset about 48dp), scrolled to the end. The danger button (Delete My Account, Delete My Data) sits at or under the system bar edge. A rare destructive action then sits next to the bottom gesture area.
**Fix:** `paddingBottom: rt.insets.bottom + theme.spacing.xxl` for the pushed variant.

## P3 (batched)

- `PrivacyScreen.tsx:79` — `void Linking.openURL(url)` has no catch. With no handler for the URL it is an unhandled rejection with no user feedback. Flag-gated off today.
- `SettingsPage.tsx:19-22` — `KeyboardAvoidingView` has no `keyboardVerticalOffset` under a native header. On iOS the bottom padding is short by the header height. Not driven.
- `PreferencesScreen.tsx:125-136` — `singleRow` Capture Priority holds three options at one-third width each. "Balanced" at the 2.0x ceiling will probably wrap mid-word. Flag-gated (`experimentalCamera`).
- `photoToggles.ts:23-45` — four toggle labels are literals outside `settingsCopy`. `ui-ux-standards.md` says all app copy comes from the copy owner.
- `AccountScreen.tsx:75-81` — `disconnectHintTemplate` ("To disconnect {provider}, delete your account.") steers a user to the destructive action. It also instructs how to use a control, which is against the minimal-copy rule. Shown only when the provider switch endpoint is unset.

## Test findings

### NAV-T-1 — Never fails: `flow.settingsHub.test.tsx`

See NAV-3. It mocks `expo-router` and asserts a mocked `push` plus `existsSync`. A broken stack screen name, a missing title, or a double push would all pass.

### NAV-T-4 — Never fails: `settingsPages.saveScope.test.tsx:59-84`

`queryByRole('button', { name: 'Save photo settings' })` is null because that button no longer exists. `expect(router.back).not.toHaveBeenCalled()` holds because nothing calls it. The file also has no `flow.` prefix and no plain-language block. The still-useful cases (capture priority mapping, analytics off) should move into a `flow.` file. The analytics-**on** record and the signed-out toggle are not covered.

### NAV-T-5 — Coverage gap: dialog flows with the real stack

`flow.accountDeletion` and `flow.userDataDeletion` render the screens directly with a mocked router. No test checks the stack after Delete My Data (NAV-1), or that Back from the deleting dialog is inert in a real navigator. Prefer `renderRouter` for NAV-1.

## Handoffs

- `review-aesthetics-tokens`: `photoToggles.ts` literal labels (see P3). `PROVIDER_NAMES` and the provider-switch copy are split between `authCopy` and `settingsCopy` (`ProviderSwitchDialog.tsx:14-18`, `AccountScreen.tsx:27-31`).
- `review-duplication`: `PROVIDER_NAMES` is declared in both `AccountScreen.tsx` and `ProviderSwitchDialog.tsx`.
- `review-logic`: the ordering in NAV-2 deserves a logic-lens look at `settleEmailSync`.

## Open questions for a human (design decisions are authoritative)

- `docs/agents/ui-ux/decision-records/user-data-deletion.md`, `account-deletion.md` and `current-state/email-opt-in.md` still `govern` `settings/index.tsx` and describe one Settings screen with a "Delete Account" button. The code now splits Account, Privacy and Data, Preferences, and the button reads "Delete My Account". Records need a confirmed update. I did not edit them.
- The user-data-deletion warning says "those being sent" are deleted, but the action is blocked while a send runs. Intended wording or a mismatch?
- `email-opt-in.md` says copy states that the user can turn updates off in Settings; the card shows none. Left alone under the minimal-copy rule.

## Not reviewed

- Device behavior: keyboard cover, glass surfaces, 2.0x text, both themes, native-tabs hit areas. None was driven.
- Shared controls (`AppButton`, `ToggleRow`, `SegmentedControl`, `DialogShell`) beyond the states these screens rely on. `DialogShell` titles carry no header role (another lens).
- `SharingSettings` and `OrganizationPermissions` internals (organizations feature).
- Jest was not run; no pass or fail claim is made.
