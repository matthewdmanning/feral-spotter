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
