# Proposal: design-doc updates for reorg-settings

Draft. Nothing in `docs/agents/ui-ux/` changes until the user confirms.
Every block below is literal doc text in the template's format (`reference/design-decision-template.md`).
On confirm, `last_reviewed` becomes the confirm date. `governs` and other frontmatter not shown stay as they are.

## Edits to existing docs

### `current-state/email-opt-in.md`

Frontmatter `governs`: `src/features/settings/screens/settings/index.tsx` becomes `src/features/settings/screens/settings/AccountScreen.tsx`.

Replace the Context section with:

```markdown
## Context

- First-run chain: sign-in or register, then `email-opt-in`, then `analytics-consent`.
- Account page / `AccountScreen`: a "Communications" card. It shows the account address, or an email field when the account has none.
```

Design Specifications and Reason: unchanged.

### `current-state/camera-capture-priority.md`

Frontmatter `governs`: `src/features/settings/screens/settings/index.tsx` becomes `src/features/settings/screens/settings/PreferencesScreen.tsx`.

Replace the Context section with:

```markdown
## Context

- Preferences page / `PreferencesScreen`: the "Photos" card offers experimental controls for native camera capture.
- Capture Priority (`CapturePriority`) expresses the same speed-versus-quality choice as iOS.
```

Design Specifications and Reason: unchanged.

### `decision-records/account-deletion.md`

Frontmatter `governs`: `src/features/settings/screens/settings/index.tsx` becomes `src/features/settings/screens/settings/AccountScreen.tsx`.

Replace the Context section with:

```markdown
## Context

- Account page / `AccountScreen`: an "Account" card with a "Delete My Account" button.
- Deletion guard / `AccountDeletionDialogs`: the warning, the Sightings warning and the password confirmation.
```

In Design Specifications, replace the first and the eleventh bullet with:

```markdown
- The Account card is the last card on the Account page. Its only action is "Delete My Account", in the danger style.
```

```markdown
- The password step's action names what it deletes: "Delete My Account", or "Delete Sightings and Account" when the box was checked.
```

Reason: unchanged.

### `decision-records/user-data-deletion.md`

Frontmatter `governs`: `src/features/settings/screens/settings/index.tsx` becomes `src/features/settings/screens/settings/PrivacyScreen.tsx`.

Replace the Context section with:

```markdown
## Context

- Privacy and Data page / `PrivacyScreen`: a "Your Data" card with "Download My Data" and "Delete My Data" buttons.
- Deletion guard / `UserDataDeletionDialogs`: the warning and the identity step. The identity step is shared with account deletion (`DeletionIdentityStep`).
```

In Design Specifications, replace the first two bullets with:

```markdown
- The Your Data card is the last card on the Privacy and Data page. "Delete My Data", in the danger style, is its last action.
- "Delete My Data" shows only when the Delete My Data service is configured and the user is signed in.
```

Reason: unchanged.

### `decision-records/sign-in-method.md`

Frontmatter `governs`: `src/features/settings/screens/settings/index.tsx` becomes `src/features/settings/screens/settings/AccountScreen.tsx`.

In Context, replace the first bullet with:

```markdown
- Account page / `AccountScreen`: a "Sign-In" card shows how the account signs in and the one matching action.
```

Under "The card", replace the first bullet with:

```markdown
- The "Sign-In" card is the first card on the Account page. It shows only when signed in.
```

Under "The card", in the provider-account bullet, replace the "When it is not" sub-bullet with:

```markdown
- When it is not: no action, and the hint "To disconnect <Provider>, delete your account." only while the Account card is shown.
```

Reason: unchanged.

## New docs

### `current-state/settings-structure.md`

```markdown
---
topic: settings-structure
status: active
last_reviewed: YYYY-MM-DD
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

- Settings tab / `SettingsScreen`: the hub. One row per Settings page.
- Settings pages: Account page / `AccountScreen`, Privacy and Data page / `PrivacyScreen`, Preferences page / `PreferencesScreen`.
- Page frame / `SettingsPage`: the title, background and scrolling shared by the hub and each page.
- "Policies" card and "Analytics" card: on the Privacy and Data page.

## Design Specifications

- The hub shows its title, one card of three page rows, then the app name and version.
- Each row has a leading icon in the accent color, a label and a trailing caret. The whole row is one target.
- Row order: Account, Privacy and Data, Preferences.
- A row opens its page. The page has a header with its title and Back.
- Back from a page returns to the hub.
- Back from the hub returns to the screen before Settings, never to a Settings page.
- Each page has the same background and glass cards as the hub.
- Account page, in order: Sign-In, Communications, Organizations (when organizations are offered), Account.
- Privacy and Data page, in order: Policies, Analytics, sharing cards (when organizations are offered), Your Data.
- Preferences page, in order: Look and Feel, Photos.
- A destructive card is the last card on its page.
- The Policies card always links to the Data Usage Agreement. It links to the Privacy Policy and the Data Policy only once each is published. A published policy opens in the browser.
- The Analytics card has one "Usage Analytics" switch. It shows the account's analytics choice.
- Every setting applies at once. No page has Save or Discard buttons.

## Reason

- Grouping by task keeps each page short. Everyday preferences no longer sit beside rare account and destructive actions.
- Who the user is, what happens to their data, and how the app behaves are three separate questions; each has its own page.
- The user must be able to reverse the analytics choice in one place, at any time, as with email updates.
- A link to an unpublished policy would lead nowhere, so it is hidden.
- A rare destructive action stays away from everyday settings.
- Leaving Settings returns the user to where they were, such as a Sighting in progress.
```

### `decision-records/user-data-export.md`

```markdown
---
topic: user-data-export
status: active
last_reviewed: YYYY-MM-DD
governs:
  - src/features/settings/screens/settings/PrivacyScreen.tsx
  - src/features/settings/hooks/useUserDataExport.ts
  - src/features/settings/lib/userDataExport.ts
  - functions/src/export/exportUserData.ts
derives_from: []
---

# Download My Data Design Decision

## Context

- Privacy and Data page / `PrivacyScreen`: "Download My Data" button in the "Your Data" card.
- Data copy / `exportUserData`: one readable file of what the service holds about the user.

## Design Specifications

- "Download My Data", in the secondary style, sits above "Delete My Data".
- It shows only when the Download My Data service is configured and the user is signed in.
- Pressing it opens the system folder picker. Cancel saves nothing and shows nothing.
- While the copy is prepared, the button shows a busy state.
- The copy is one file whose name carries the date. It never replaces an earlier copy in the folder; a later copy gets a number.
- The copy holds the account profile, consent choices and their history, each Sighting's details, and organization memberships, sharing permissions, comments and reactions.
- The copy lists each photo by name, type and size. It does not include the images.
- The download asks for no password or provider sign-in.
- Success shows "Data downloaded". The message names the file and says photos are listed, not included.
- Failure saves nothing and shows "Could not download data".

## Reason

- The user must be able to see what the service holds about them, in one readable file.
- The copy shows only what the user can already see, so it needs no identity step.
- The user already has the photos; leaving them out keeps the download small.
- A cancelled or failed download leaves no partial file, so the folder never holds a copy the user cannot trust.
- Saving beside an earlier copy, never over it, keeps every copy the user made.
```

## Not proposed

- `analytics-consent` first-run screen: unchanged.
- Deletion warnings and copy: unchanged, except the button label.

## Open decisions

- Account page: the danger card heading "Account" repeats the page title. Keep it, or rename it.
