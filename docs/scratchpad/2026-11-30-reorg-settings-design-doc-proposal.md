# Proposal: design-doc updates for reorg-settings

Draft only. Nothing in `docs/agents/ui-ux/` is changed until the user confirms.
Each section: file → exact old text → proposed new text. Frontmatter `last_reviewed` becomes the confirm date.

Code state this matches: branch `reorg-settings`.

## 1. `current-state/email-opt-in.md`

**Frontmatter `governs`:** replace `src/features/settings/screens/settings/index.tsx` → `src/features/settings/screens/settings/AccountScreen.tsx`.

**Context:**

- Old: `Settings has a "Communications" card. It shows the account address, or an email field when the account has none.`
- New: `Settings → Account page / `AccountScreen`has a "Communications" card. It shows the account address, or an email field when the account has none.`

**Specifications:** no change. "Turn it off in Settings" stays true (Settings → Account).

## 2. `current-state/camera-capture-priority.md`

**Frontmatter `governs`:** replace `src/features/settings/screens/settings/index.tsx` → `src/features/settings/screens/settings/PreferencesScreen.tsx`.

**Context:**

- Old: `Settings offers experimental controls for native camera capture.`
- New: `Settings → Preferences page / `PreferencesScreen`, Photos card, offers experimental controls for native camera capture.`

## 3. `decision-records/account-deletion.md`

**Frontmatter `governs`:** replace `.../settings/index.tsx` → `.../settings/AccountScreen.tsx`.

**Context:**

- Old: `Settings screen / `SettingsScreen`: an "Account" card with a "Delete Account" button.`
- New: `Settings → Account page / `AccountScreen`: an "Account" card with a "Delete My Account" button.`

**Specifications:**

- Old: `The Account card is the last card in Settings. Its only action is "Delete Account", in the danger style.`
- New: `The Account card is the last card on the Account page. Its only action is "Delete My Account", in the danger style.`
- Old: `The password step's action names what it deletes: "Delete Account", or "Delete Sightings and Account" when the box was checked.`
- New: `The password step's action names what it deletes: "Delete My Account", or "Delete Sightings and Account" when the box was checked.`

**Open question:** the card heading "Account" repeats the page title "Account". Options: keep; or rename the heading (e.g. "Delete Account" is now redundant with the button).

## 4. `decision-records/user-data-deletion.md`

**Frontmatter `governs`:** replace `.../settings/index.tsx` → `.../settings/PrivacyScreen.tsx`.

**Context:**

- Old: `Settings screen / `SettingsScreen`: a "Your Data" card with a "Delete My Data" button, just above the Account card.`
- New: `Settings → Privacy and Data page / `PrivacyScreen`: a "Your Data" card with "Download My Data" and "Delete My Data" buttons.`

**Specifications:**

- Old: `The Your Data card sits just above the Account card. Its only action is "Delete My Data", in the danger style.`
- New: `The Your Data card is the last card on the Privacy and Data page. "Delete My Data", in the danger style, is its last action; "Download My Data" sits above it.`
- Old: `The card shows only when the Delete My Data service is configured and the user is signed in.`
- New: `"Delete My Data" shows only when its service is configured and the user is signed in. The card shows when either of its actions does.`

**Reason:** unchanged.

## 5. `decision-records/sign-in-method.md`

**Frontmatter `governs`:** replace `.../settings/index.tsx` → `.../settings/AccountScreen.tsx`.

**Context:**

- Old: `Settings / `SettingsScreen`: a "Sign-In" card shows how the account signs in and the one matching action.`
- New: `Settings → Account page / `AccountScreen`: a "Sign-In" card shows how the account signs in and the one matching action.`

**Specifications:**

- Old: `The "Sign-In" card sits directly above the Your Data card. It shows only when signed in.`
- New: `The "Sign-In" card is the first card on the Account page. It shows only when signed in.`
- Old: `... only while the Delete Account card is shown.`
- New: `... only while the Account card (Delete My Account) is shown.`
- Step 9 copy `Finish the switch from Settings.` stays true.

## 6. New: `current-state/settings-structure.md`

```markdown
---
topic: settings-structure
status: active
last_reviewed: <confirm date>
governs:
  - src/features/settings/screens/settings/index.tsx
  - src/features/settings/screens/settings/SettingsPage.tsx
  - src/features/settings/screens/settings/AccountScreen.tsx
  - src/features/settings/screens/settings/PrivacyScreen.tsx
  - src/features/settings/screens/settings/PreferencesScreen.tsx
  - src/app/_layout.tsx
derives_from: []
---

# Settings Structure Design Decision

## Context

- Settings tab / `SettingsScreen`: the hub.
- Settings pages: Account / `AccountScreen`, Privacy and Data / `PrivacyScreen`, Preferences / `PreferencesScreen`.

## Design Specifications

- The Settings tab shows the screen title, one card of three page rows, then a card with the app name and version.
- Each row: leading icon in the accent color, label, trailing caret. The whole row is one target. Order: Account, Privacy and Data, Preferences.
- A row opens its page over the tabs, with the shared stack header (page title, Back).
- Every page uses the same ambient background and glass cards as the hub.
- Account, in order: Sign-In, Communications, Organizations (when on), Account.
- Privacy and Data, in order: Policies, Analytics, sharing cards (when Organizations is on), Your Data.
- Preferences, in order: Look and Feel, Photos.
- A destructive card is the last card on its page.
- Policies card: "Data Usage Agreement" link always; "Privacy Policy" and "Data Policy" links only once the policies are published. A published policy opens in the browser.
- Analytics card: one "Usage Analytics" switch. It reflects the account's analytics choice; a change applies at once.
- Every setting applies at once. No page has Save or Discard.

## Reason

- One long list mixed everyday preferences with rare account and destructive actions. Grouping by task keeps each page short.
- Who the user is (sign-in, email, organizations) sits apart from what happens to their data (policies, analytics, sharing, download, deletion) and how the app behaves on this device.
- The analytics choice made in first run must be reversible in one place, like email updates.
- Unpublished policies show no link, so no link leads nowhere.
```

## 7. New: `decision-records/user-data-export.md`

```markdown
---
topic: user-data-export
status: active
last_reviewed: <confirm date>
governs:
  - src/features/settings/screens/settings/PrivacyScreen.tsx
  - src/features/settings/hooks/useUserDataExport.ts
  - src/features/settings/lib/userDataExport.ts
  - functions/src/export/exportUserData.ts
derives_from: []
---

# Download My Data Design Decision

## Context

- Settings → Privacy and Data page / `PrivacyScreen`: "Download My Data" in the "Your Data" card.

## Design Specifications

- "Download My Data", secondary style, sits above "Delete My Data". It shows only when its service is configured and the user is signed in.
- A press opens the system folder picker. Cancelling it does nothing.
- While the copy is prepared, the button shows a busy state.
- The copy is one JSON file named for the local date. An earlier copy in the folder is never overwritten; a later one gets a number.
- The copy holds the account profile, consent choices and their history, each Sighting's details, and organization memberships, sharing permissions, comments and reactions.
- Photos are listed by name, type and size; the images are not included.
- Success shows "Data downloaded", naming the file and saying photos are listed, not included.
- Failure saves nothing and shows "Could not download data".
- No re-authentication: the copy only shows the user what they can already see.

## Reason

- The user can see what the service holds about them, in one readable file.
- Leaving photos out keeps the download small; the user already has them on the device or can see them in the app.
- A failed or cancelled download leaves no partial file.
```

## Not proposed

- `analytics-consent` first-run screen: unchanged.
- No change to deletion warnings or copy beyond the button label.
