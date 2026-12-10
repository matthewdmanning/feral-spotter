# Baseline: review-aesthetics-tokens #3 (audit-review-aesthetics-tokens)

Transcript: agent-a16a59784c799ae07.jsonl

# Code audit, STYLE lens: Settings screens

I reviewed `origin/reorg-settings` (Settings screens and styles) by reading `git show` output only. I did not run tests or any device check. No report file was written, per the no-report-files note.

**Branch.** The checkout is `doc-path-audit/2026-12-04` and I was told not to switch. Its `src/features/settings/screens/settings/index.tsx` is the old single-page Settings screen. On `origin/reorg-settings` it is a hub that links to `AccountScreen`, `PreferencesScreen` and `PrivacyScreen`, which share `SettingsPage`. All findings are from the remote version.

## Summary

- **Hex and raw values:** none. No hex, rgb, `fontSize`, `fontWeight` or inline `style={{}}` in any `.tsx` or `.styles.ts` under `src/features/settings/screens/settings/`. The only literals are `height: 1` for the divider hairline and `'100%'` in `inner`, both legitimate. Styles use `StyleSheet.create((theme, rt) => …)` with theme tokens.
- **Inline copy:** none outside central config. Screens use `settingsCopy`, `authCopy`, `commonCopy`, `navigationCopy` and `organizationCopy`. The `settingsCopy` and `navigationCopy` keys I checked exist; I did not check every `authCopy`/`organizationCopy` key.
- **Counts:** 0 P1, 0 P2, 5 P3.
- **Not verified:** contrast ratios, native glass appearance, and the dialog and sharing components' internals.

## Findings

### STYLE-1: P3. Uneven spacing in the Photos card

**Where:** `PreferencesScreen.tsx`, Photos card, and `toggleGroup` in `index.styles.ts`. **Basis:** source. **Confidence:** confirmed.

Rows inside a group are separated by `divider`, which gives 16dp each side. The photo group, the Developer group (with its `groupTitle`) and the capture-priority control are siblings in the card, separated only by the card's 12dp gap, with no divider. The Developer title sits closer to the row above than rows sit to each other.

**Human path:** Settings, then Preferences, with Developer Mode toggles or experimental camera on, then scroll the Photos card.

**Fix:** put a `divider` before the Developer group and before `SegmentedControl`, as the Appearance card does between the theme control and haptics. The `index.styles.ts` comment "card gap (12)" hard-codes a value. Use `layout.stackGap` or a token reference.

### STYLE-2: P3. Same label, two button faces on the Account screen

**Where:** `AccountScreen.tsx`, Communications card. **Basis:** source. **Confidence:** confirmed.

Subscribe is a `size="compact"` secondary button in `actionRow`, and a full-width regular secondary `AppButton` in the email-field branch (`fieldAction === 'subscribe'`). The two never show at once, but the same action changes size between states.

**Fix:** use one size and layout for both branches.

### STYLE-3: P3. Header margin on top of the host gap

**Where:** `index.styles.ts`, `header: { marginTop: spacing.lg }` inside `inner`, which already has `gap: spacing.lg`. **Basis:** source. **Confidence:** plausible (needs a device check).

The standards say the host owns inter-card spacing. On the hub, the title sits `rt.insets.top` plus 16dp below the top. On pushed pages `root` uses `paddingTop: spacing.lg` and has no header.

**Fix:** if the hub's extra 16dp is deliberate, move it into the `inTab` variant of `root.paddingTop` rather than a margin on `header`.

### STYLE-4: P3. The hub's row component is custom, not shared

**Where:** `index.tsx`, `Pressable` with `styles.linkRow`. **Basis:** source. **Confidence:** confirmed.

Tokens are correct (`opacity.pressed`, `controlHeight.touchTarget`). But `PrivacyScreen` policy links use `TextButton` with a different face. The two sets of link rows differ in label style and icon size (`iconSize.lg` versus `iconSize.md`).

**Fix:** reuse a shared navigation-row molecule if one exists (see handoffs).

### STYLE-5: P3. Placeholder duplicates the label in the password field

**Where:** `DeletionIdentityStep.tsx`, `label={authCopy.password}` and `placeholder={authCopy.password}`. **Basis:** source. **Confidence:** confirmed.

The placeholder adds no information and puts muted text under the label. Copy is central, so the standard is met. I did not verify placeholder contrast.

**Fix:** drop the placeholder or use a distinct hint.

## Copy check

No literal copy in components, hooks or routes. `settingsCopy.disconnectHintTemplate` ("To disconnect {provider}, delete your account.") explains a consequence rather than narrating a control. I read it as a material service fact, so it stays.

## Test findings

Not reviewed in depth. The branch's `__tests__` include `settingsPages.saveScope.test.tsx`, `flow.settingsHub.test.tsx` and `policyLinks.test.tsx`. I did not read them for resolved-style assertions or Unistyles mock use.

## Handoffs

- `review-navigation-ui`: the hub `Pressable` rows in `index.tsx` (`accessibilityRole="link"`, `router.push`), and pushed pages relying on the stack header with no title in `SettingsPage`.
- `review-duplication`: STYLE-4, whether a shared link-row molecule exists.
- `review-mvvm`: `PreferencesScreen` derives `capturePriority` from two settings inside the view.

## Not reviewed

- `SharingSettings` and `OrganizationPermissions`, rendered inside Privacy.
- The four dialog components beyond a grep for raw values.
- Contrast calculations and glass over the ambient gradient.
- `docs/agents/ui-ux/current-state/*.md`, `UI_COPY.md`, `unistyles.ts`, `constants.ts` and the latest `docs/reviews/*review-ui-ux.md`. I did not check whether any finding repeats a prior one.

## Memory

Nothing new to save.

## WHY lines

- WHY docs/agents/code-review-protocol.md: the task prompt said to read it first; it gave the report format and evidence rules.
- WHY docs/agents/ui-ux-standards.md: the prompt's "Also read" list; it gave the spacing, token and copy rules.
- WHY src/features/settings/screens/settings/index.styles.ts and index.tsx: the review target named in the task.
- WHY src/shared/config/themes.ts: part of the token vocabulary the prompt listed.
- WHY git ls-tree and git show on origin/reorg-settings: the task named that branch and the local checkout differed.
- WHY SettingsPage, AccountScreen, PreferencesScreen, PrivacyScreen on origin/reorg-settings: the branch's new files, found through the ls-tree listing.
- WHY settingsCopy.ts, text.ts (keys) and AppButton/TextButton on the remote branch: to confirm the copy keys exist and to check button sizing.
- WHY grep for hex, rgb, fontSize, inline style and margin over the settings screens: the lens's raw-values check.
