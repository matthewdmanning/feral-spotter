---
title: Email updates opt-in
tags:
  - implementation
  - consent
---

# Email updates opt-in

**Scope:** feature
**Issues/spec:** none filed; requested directly by the project owner
**Date:** 2026-10-24
**Branch/PR:** `feat/email-opt-in`

## Scope

**In scope:**

- [x] An email opt-in screen, asked before the analytics screen.
- [x] An opt-in / opt-out control in Settings.
- [x] A persisted `emailOptIn` flag in the consent store.

**Out of scope / not addressed:**

- Sending email, and any list or backend that holds opted-in addresses.
- A server copy of the choice (see Follow-ups).
- Existing installs: they do not see the screen. Their flag is off until they use Settings.

## Intent

**Purpose:** Let a user choose whether FeralSpotter may email them news and project updates. The user can change the choice at any time.

## Design decisions and reasoning

### The box starts unchecked

- **Decision:** The opt-in box is off by default. Continue without a choice means "no".
- **Reason:** Email is an opt-in. The analytics box is on by default, but analytics is a different kind of choice.
- **Affected journey/state:** `emailOptIn` state in the first-run chain.
- **Related decision:** [[agents/ui-ux/current-state/email-opt-in]]

### The flag lives in the consent store

- **Decision:** `emailOptIn` is a field of `useConsentStore`. `CONSENT_VERSION` is not bumped.
- **Reason:** The store already holds the analytics opt-in. The new flag is separate from the data-collection disclosure. Declining it never blocks the app.
- **Affected journey/state:** Settings, `emailOptIn`.

### The choice is local only

- **Decision:** The choice is stored on the device. It is not sent to a server.
- **Reason:** `docs/agents/backend.md` says Firestore is not an application database. No other store for addresses exists. A server list needs its own decision and ADR.

## What shipped

- `src/screens/email-opt-in/` and the route `src/app/email-opt-in.tsx`.
- Sign-in and register now go to `/email-opt-in`. That screen goes to `/analytics-consent`.
- `useConsentStore`: `emailOptIn`, `setEmailOptIn`, `hasOptedInToEmail()`.
- Copy in `src/content/consentDisclosure.json` (`emailOptIn`).
- A "Communications" card in Settings. The toggle applies at once, like theme and haptics. It does not wait for Save.

## Tests

**Model or flow covered:** Plain cases on a pure decision. The screen has no states beyond one checkbox.

| Test file                                                      | What it verifies                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/screens/email-opt-in/__tests__/EmailOptInScreen.test.tsx` | Continue with no choice stores off. Checking the box stores on. Both go to `/analytics-consent`. |
| `src/screens/sign-in/__tests__/SignInScreen.test.tsx`          | Sign-in now routes to `/email-opt-in`.                                                           |

**Not tested:**

- The Settings toggle. It is a direct bind of `ToggleRow` to the store.
- Registration routing. The register screen has no test.

## Verification status

**Run and passing:**

- [x] Type checking: `npx tsc --noEmit`. No errors in `src/`. One error exists in `node_modules/phosphor-react-native` (`className` prop).
- [x] Unit/model tests: `npx jest`. 82 suites, 372 tests.
- [x] Lint: `npx expo lint src __tests__`. 0 errors. 3 warnings, none in changed files.
- [x] Formatting: `npx prettier --check` on changed files.

**Unverified:**

- [ ] Build (`npm run android`). Not run.
- [ ] Device or emulator pass of the first-run chain and the Settings toggle.
- [ ] CodeQL and security checks. These run in CI.
- [ ] `npm run typecheck` second project (`tsconfig.server.json`). Not run.

## Graveyard: pivots and corrections

### First-run FSM doc is out of date

- **Finding:** `planning/grilling/2026-07-27-onboarding-registration-consent-fsm.md` lists a `profile` screen that no longer exists. It also says analytics goes to consent. The code goes to Home.
- **Impact:** The `emailOptIn` state was added to the doc. The old parts are marked stale, not rewritten.
- **Resolution:** Left for a later doc pass.

## Follow-ups and known limitations

- [x] Tool chosen: EmailOctopus. See [ADR-0007](../adr/0007-emailoctopus-for-email-updates.md).
- [x] Sync path decided and built. See the 2026-10-26 section of ADR-0007.
- [ ] Deploy `syncEmailSubscription`. Set `EMAIL_API_KEY`, `EMAIL_LIST_ID` and `EXPO_PUBLIC_EMAIL_SYNC_URL`.
- [ ] Record when and which copy version the user saw.
- [ ] Revise the opt-in copy. See issue #417.
- [ ] Update the Play Data Safety and Apple privacy labels when email is actually sent. See `docs/references/privacy-nutrition-labels.md`.
- [ ] Add a link to the unsubscribe and the privacy policy in each email.
- Users with a hidden or missing account email (`AuthUser.email` can be `null`) can opt in, but no address exists to send to.

## Implementation updates

<!-- Append dated entries when modifying this feature after the initial implementation. -->

## 2026-11-11 — fix

**Purpose:** Issue #449: avoid keeping an email-entry field permanently visible while still collecting an address for accounts whose signed-in identity has none.
**Change:** Settings now shows only the account address. Missing-email accounts open the existing `DialogShell` once per account and retain an Add email action for retry; cancel, validation, verification-link success, and recent-login failures keep the existing `useChangeEmail` behavior.

**Test:** `SettingsScreen.email.test.tsx` covers existing-email rendering, missing-email prompting, cancellation, account-scoped input, validation, retry, and verification-link success and failure handling.

**Verification:** Full Jest suite: 120 suites, 540 tests passed; typecheck, ESLint, Prettier and diff checks passed. Native dialog and on-screen keyboard behavior have not been exercised on a device.

## 2026-11-02 — fix

**Purpose:** Codebase review: hardware Back escaped the consent steps, a killed chain never resumed, the entry gate could act before consent hydrated, re-consent sent signed-in users to sign-in, and the PostHog wrapper remounted the app when consent flipped.
**Change:**

- `ConsentChoiceScreen` swallows hardware Back; it also follows a late `defaultChecked` until touched.
- `useEntryGate` waits for `useConsentHydrated()` and routes a signed-in user to `nextConsentRoute()` when a step is unanswered (spec updated).
- `routeAfterDeviceConsent()` (consentFlow) replaces the hard-coded `/sign-in` after device consent; the foreground recheck is single-flight and catches errors.
- `AppProviders`: PostHogProvider is a zero-size sibling of the app, not its parent.
- `useBackHandler` subscribes once and calls the latest handler via a ref.
- Google sign-in dismissal throws `SIGN_IN_CANCELLED` (verified against installed v16 `isCancelledResponse`).
- Every `feralspotter://` system path lands on Home (`+native-intent.ts`), where the gate runs. The duplicate root `feral-reports` route is removed.
- Cat Form redirects a stale `edit` id instead of saving a new cat; route params are normalized (`utils/routeParam.ts`).
  Tests: Home tests now use the real consent store; the gate model adds stale-version and unanswered-step journeys. `consentFlow.test.ts` covers `routeAfterDeviceConsent`. Not checked on device.

## 2026-11-02 — fix (server)

**Purpose:** Anyone can register an email/password account with another person's address; an unverified token could unsubscribe that person.
**Change:** `setEmailSubscription` skips unsubscribe unless `email_verified` (returns 204, no provider call). Unverified subscribe is unchanged: it stays `pending` and EmailOctopus asks the owner to confirm (ADR-0007). Test: `email.test.ts` "does not unsubscribe an unverified address".

## 2026-11-03 — fix (reverts the 2026-11-02 server entry)

**Purpose:** Owner clarification: an account has exactly one email address, the email itself unsubscribes with a single button (no text input), and the subscription covers email only, never account deletion. A stranger cannot hold another person's address, so the unverified-unsubscribe guard protected nothing. It also broke a real case: an unverified user's in-app opt-out was dropped, and confirming the earlier `pending` signup would then subscribe them.
**Change:** Unsubscribe always acts on the token's address. Test: `email.test.ts` "unsubscribes an unverified address too". Account deletion is tracked separately (sub-issue of #401).

## 2026-11-24 — fix

**Purpose** — Issue #507 reports that Settings tells users to sign out even though the app offers no sign-out control.

**Change** — The email error explains that updating the address requires a recent sign-in. The existing Settings email test checks the revised message.

## 2026-11-27 — fix

**Purpose:** a cold start to `/intro-flow` logged four unhandled `PRELOAD` errors in dev (#495). `NativeTabs` preloads the Reports and Settings tabs on mount, and the gate then replaced the route in the same cold start.
**Change:** `useEntryGate` now returns whether the tabs may show, and the `(home-tabs)` layout runs it instead of Home. The layout renders no tabs until a consented, signed-in user is ready. The gate model test moved to `src/features/auth/hooks/__tests__/useEntryGate.model.test.tsx` and also asserts that tabs show only in the ready state. Verified: `tsc`, ESLint, the gate test, and a cold start on the Pixel 7 dev client (intro screen, 0 `PRELOAD` errors, 0 "initial navigation state" errors). Unverified on device: a signed-in cold start to Home.

## 2026-11-28 — fix

**Purpose:** review of #529 found three gaps in the #495 fix. A failed read of saved consent left a permanent blank screen. A cold start with an unanswered email or analytics step mounted the tabs, then replaced them: the same `PRELOAD` case. The gate test did not render the real layout, so removing its check stayed green.
**Change:**

- `useConsentHydrated` also settles when the read fails. The defaults stand (not accepted), so the gate sends the user to `/intro-flow`.
- The gate opens the tabs once the disclosure is accepted and the user is signed in. An unanswered optional step is pushed over the tabs after the account's answers are refreshed. `continueConsentChain` ends the chain with `goHome()`, which pops back to those tabs.
- `useEntryGate.model.test.tsx` renders `HomeTabsLayout` with a mount spy at `NativeTabs`. It asserts no mount before a redirect, a push (not a replace) for an unanswered step, and `/intro-flow` after a failed read. Each assertion fails with its fix reverted.
- `AnalyticsConsentScreen.test.tsx` expects `dismissTo('/')`.

Verified: `tsc`, ESLint, full Jest. Unverified on device: a cold start with an unanswered step.

## 2026-11-30 — extension

**Purpose:** owner request: Settings' Communications card manages Email Updates with buttons, and an account without an address enters one inline instead of in an auto-opened dialog.
**Change:**

- Address on the account: "Your email: …", "Email Updates: On/Off", then Unsubscribe (revokes the opt-in; the backend drops the address) or Subscribe. Replaces the switch.
- No address: an inline Email field with Add email and, when not subscribed, Subscribe. Both send the verification link only for a valid address; Subscribe also records the opt-in. The add-email dialog is gone.
- Validation (`emailAddressProblem` in `shared/utils/validation.ts`, `useChangeEmail`): quiet while first typing; a non-empty invalid value errors on blur; a press errors on any invalid value, empty included; once shown, the error updates per keystroke. Buttons stay enabled; the value is kept. `TextField` gained an `error` prop (danger edge, message below).
- `EmailSubscriptionRuntime` (AppProviders): a Subscribe made before the address exists cannot sync, since the backend reads the token's address. When the account's address arrives, it syncs the opt-in again with a fresh token. Meanwhile it reloads the account on each return to the foreground.
- Tests: `flow.communications.test.tsx` (replaces `SettingsScreen.email.test.tsx`) drives invalid entry, the fix clearing the error, Subscribe, the address arriving and the re-sync, Unsubscribe, an empty press, a rejected link request, and an account switch. `SettingsScreen.saveScope.test.tsx` presses Subscribe instead of the switch.

Verified: `tsc`, ESLint, full Jest. Unverified on device: layout at 2.0× text, keyboard over the field, the foreground reload after following a link.

## 2026-11-30 — fix (UI review of the extension above)

**Purpose:** an adversarial review found clutter and inconsistencies in the new Communications card.
**Change:**

- After a link is sent, the card shows "Verification sent to {email}" and "Use a Different Email", not an empty field.
- The field has one action: Subscribe while Email Updates are offered, else Add Email. Only that action's button shows progress.
- With an address: the address in body text, then an "Email Updates" row with a trailing compact Subscribe or Unsubscribe. The "Your email:" prefix and the On/Off line are gone.
- Every Communications button uses the secondary style, like the rest of Settings. "Add Email" is title case. "Enter a valid email address." ends with a period.
- `flow.communications.test.tsx` covers the sent state, retyping, and the flag-off Add Email path.

Verified: `tsc`, ESLint, Settings Jest suites. Unverified: any rendered view; no device or emulator was reachable.

## 2026-11-30 — fix (page-wide findings from the same review)

**Purpose:** the review also found three older layout issues on Settings.
**Change:**

- Haptic Feedback joins the theme in one card, now titled "Look and Feel", with a divider between them. It no longer sits alone in an untitled card.
- The Organizations link sits in its own "Organizations" card as "Manage Memberships", instead of floating between cards.
- Unsubscribe uses the ghost style at Subscribe's size: rare, so less weight.

Verified: `tsc`, ESLint, full Jest (one unrelated `posthogClient.test.ts` flake passed on rerun). Unverified: any rendered view.

## 2026-11-30 — fix

**Purpose:** a Subscribe made without an address never reached the mailing list if the app restarted before the user verified. The runtime only caught the address arriving while it ran. A failed sync was also never retried.
**Change:** the consent store persists `emailSyncOwed`, set by each email choice and cleared by `settleEmailSync` once a sync of the current choice lands. `EmailSubscriptionRuntime` retries an owed sync with a fresh token whenever the account has an address and the device is online: at start, when the address arrives, and on each return to the foreground. Test: `flow.communications.test.tsx` "still subscribes when the app restarts…", which fails on the previous runtime.

Verified: `tsc`, ESLint, full Jest (849).

## 2026-11-30 — fix (sync ordering and failure)

**Purpose:** NAV-2 found rapid Subscribe/Unsubscribe requests could finish out of order, and revocation failures were silent.
**Change:** saves and runtime retries use one serialized sync queue; stale queued choices are skipped. An online transient failure gets one retry, and a failed revocation shows an error while keeping the sync debt. See [Settings](2026-11-30-reorg-settings.md).

**Tests:** `saveEmailOptIn.test.ts` covers interleaved choices and failed retries. Focused Jest, typecheck, and scoped ESLint passed. Live provider behavior remains unverified.

## 2026-12-12 — refactor (sync Model out of hooks, PR #566 review)

- The queue and retry moved to `features/permissions/lib/emailOptInSync.ts`. It returns an outcome and shows no UI (MVVM-2).
- `saveEmailOptIn` is a thin action. It shows the error only when a revocation is still owed. A background retry from `EmailSubscriptionRuntime` shows nothing (LOGIC-7).
- The sync request has a 15-second deadline (`EMAIL_SYNC_TIMEOUT_MS`).
- Tests: `permissions/lib/__tests__/emailOptInSync.test.ts` (over MSW, six cases, including a silent background retry) and the `status: 502` contract in `syncEmailSubscription.test.ts` (MVVM-T-3).
