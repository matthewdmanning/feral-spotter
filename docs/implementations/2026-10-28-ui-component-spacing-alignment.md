# Component spacing alignment: tabs, lists, accordion, button rows

**Scope:** refactor (UI spacing and layout)
**Issues/spec:** [mobile-ux-layout-best-practices.md](../agents/ui-ux/reference/mobile-ux-layout-best-practices.md)
**Date:** 2026-10-28
**Branch/PR:** `ui/component-spacing-alignment`

## Scope

**In scope:**

- [x] Bottom tab bar (`(home-tabs)/_layout.tsx`)
- [x] Lists: Feral Reports, Settings toggle lists, Cats Recorded
- [x] Accordion: Cats Recorded cat cards
- [x] Table: the open cat card's key/value rows
- [x] Two-button rows: dialog, date picker, location picker, intro flow, Settings footer, cat card actions

**Out of scope / not addressed:**

- Annotate bottom bar. It mixes a content-width button with two `flex1` buttons. Only its gap moved to a token.
- Segmented controls. They already use tokens and the 48dp floor.

## Intent

**Purpose:** Make similar elements share one spacing, one tap-target floor and one overflow behavior, so screens read as one system.

## Design decisions and reasoning

### One gap for every button row and stack

- **Decision:** `layout.stackGap` (12dp) for rows and stacks. Rows were 8 or 12.
- **Reason:** Same spacing for similar elements. 12dp is also the Material Components Android default button-group spacing (`android:spacing`).
- **Affected journey/state:** every two-button row.

### Button rows stack at large font size

- **Decision:** New `ButtonRow` molecule. It stacks when `fontScale >= BUTTON_ROW_STACK_FONT_SCALE` (1.3, in `config/constants.ts`).
- **Reason:** Reflow rule: stack a row that does not fit at large font scale. A named constant, per the tunable-parameters rule.
- **Affected journey/state:** all callers listed in scope.

### Tab bar on the 4dp grid, Material indicator size

- **Decision:** 24dp icon in a 64×32dp pill; 4dp pill padding; 12dp top padding. Was a 32dp icon, 2dp pill padding, 8dp top.
- **Reason:** 2dp was off the 4dp grid. 64×32 around 24 is the Material active indicator.
- **Affected journey/state:** Home, Reports, Settings tabs.

### Accordion header is the whole strip

- **Decision:** The card padding moved into the header `Pressable`. Header has `minHeight: controlHeight.control` (52) and a pressed state.
- **Reason:** The tap target was only the label line (28dp). Now the full-width strip is tappable and above 48dp.

### Key/value table

- **Decision:** Values right-aligned, `flexShrink: 1`, baseline-aligned with labels. Actions sit 16dp below the table (rows are 8dp apart).
- **Reason:** Long values wrap in their own column. Actions read as a separate group.

### Reports list is a FlatList

- **Decision:** `FlatList` with `keyExtractor`, `ListHeaderComponent`, `ListEmptyComponent`; `ReportCard` is `memo`. Scroll indicator on.
- **Reason:** `ScrollView` renders every card. A volunteer can hold up to 250 reports. Legend uses `gap`, not trailing margins.

### Settings dividers

- **Decision:** Toggle-list divider is a direct card child (`Fragment`, not a wrapper `View`).
- **Reason:** The wrapper put 16dp above the divider and 4dp below. Now 16dp on each side.

## What shipped

- `src/components/molecules/ButtonRow.tsx`, `ButtonRow.styles.ts` — new.
- `src/config/constants.ts` — `BUTTON_ROW_STACK_FONT_SCALE`.
- `ToggleRow` — `minHeight` 48, `gap` replaces `paddingRight`.
- `AlertHost`, `DateTimePicker`, `location-picker`, `intro-flow`, `settings`, `create` — use `ButtonRow`; local row styles removed.
- `cats` screen — Save and Remove form one action group (24dp above, 12dp between).
- `annotate` — bottom bar gap uses `layout.stackGap` (value unchanged).

## Tests

**Not tested:**

- No new test. The change is layout. The Jest Unistyles mock does not render layout, so a test would not catch a spacing failure. All existing tests pass unchanged.

## Verification status

**Run and passing:**

- [x] Type checking: `npx tsc --noEmit`
- [x] Unit/model tests: `npx jest` (87 suites, 395 tests)
- [x] Lint: `npx eslint` on changed files (one pre-existing, intentional warning in `AlertHost.tsx`)
- [x] Formatting: `npx prettier --write`

**Unverified:**

- No emulator or device pass. Check on a device: tab pill size, accordion press state, Reports pull-to-refresh, and every `ButtonRow` at Android font size "Large" and above.

## Follow-ups and known limitations

- [ ] Device pass at default and largest font size, light and dark.
- Annotate bottom bar does not stack at large font size.

## Implementation updates

### 2026-10-28 — refactor

**Purpose:** `DESIGN.md` is deprecated; the best-practices doc governs. Apply what `DESIGN.md` held back, and replace a hand-rolled list choice with the installed library.
**Change:**

- `layout.gutter` 20 → 16 (`spacing.lg`). Layout values go on the 8dp grid (§2). Affects every screen edge.
- Submission: Reset moved to the title row as a danger `TextButton`, the same pattern as Cat Form's Clear. It still confirms. Take More Photos and Finished! now share one `ButtonRow`, primary last. The 67% width is gone; actions span the gutter.
- Feral Reports: `FlatList` → `FlashList`, the list library already used by the camera strip. Card gap moved to `ItemSeparatorComponent`, because FlashList's content style takes padding only.

**Hand-rolled audit:** no other component replaces an installed library. Checked: images (no RN `Image`; `expo-image` installed), date picker (wraps `@react-native-community/datetimepicker`), switch (RN `Switch`), dialogs (app-owned on purpose, #337), segmented control and accordion (no library installed for either). Open question: the tab bar is a styled JS `Tabs`; Expo Router native tabs give the native Material bar.

**Unverified:** no device pass for the gutter change or the Submission layout.

## 2026-11-11 — fix

**Purpose:** Resolve the in-scope UI review findings F2–F7, F9 and F11 on
`review/ui-ux` while retaining touch-first native field-work scope.
**Change:** Authentication uses scrollable keyboard-avoiding forms; Onboarding's
slide content scrolls above its actions. Segmented answers wrap with content-driven
heights, a scaled minimum width and 8dp gaps. ButtonRow also checks available
width, and Box Annotation uses it in a bounded scrolling action area. Map and pin
share one viewport outside the footer. Location correction has a 48dp minimum
height. Text fields use strong input boundaries and an accent focus border.
Settings' photo Save/Discard actions live with the photo/developer controls;
appearance, communications and sharing retain independent persistence. Saving
only writes edited settings and remains on Settings.

Regression coverage: `Text.scaling.test.tsx`, `SegmentedControl.reflow.test.tsx`,
`SettingsScreen.saveScope.test.tsx`, and the map/pin containment assertion in
`LocationPicker.model.test.tsx`. These exercise rendering contracts and interaction;
they do not measure native geometry. Existing annotation, authentication,
Onboarding and control journeys also pass.

Related changes: [text/theme policy](2026-08-26-issue-320-theme-mode-and-breakpoints.md),
[organizations](2026-11-07-feat-organizations.md),
[Onboarding](2026-08-09-intro-flow-t1-hardware-back.md), and
[location](2026-08-09-consent-66-location-permission-gate.md).

Verification: full Jest run passed (119 suites, 531 tests); focused regression
runs passed. Application/server/test TypeScript, changed-file ESLint and formatting
checks are recorded in the [review](../reviews/2026-11-11-review-ui-ux.md).
Native narrow/short-screen, largest text/display size, on-screen keyboard, native
map and glass verification remain unperformed: `adb` is absent. Web, external
keyboards, TTS and screen-reader checks are excluded by the user's scope.

## 2026-11-11 — refactor

**Purpose:** Resolve second-pass findings SP1–SP4 without adding parallel copy,
configuration or test files.
**Change:** Existing Settings copy configuration now covers its remaining UI
strings. The existing shared text configuration owns auth, validation,
organization, submission and navigation copy, with named template formatting
that preserves inserted account/catalog values literally. Shared dialog defaults
and gate labels consume that owner. Feature schemas, business rules and provider
release gates remain separate from display copy. The existing permission JSON
and photo-toggle configuration remain their canonical owners.

Scaling dimensions and ratios from SP3 move into semantic theme tokens. Existing
ButtonRow coverage is extended for measured narrow/wide widths with real buttons
and callbacks; existing organization management coverage uses replacement-like
characters in a catalog name to guard template formatting. No duplicate test
files are introduced. These are renderer/interaction checks, not native geometry.

Copy changes ship with the next application bundle. No new runtime configuration
service or persistence migration is needed. Native device observations remain
unavailable; web, external keyboard and nonvisual features remain excluded.
See [second-pass status](../reviews/2026-11-11-review-ui-ux.md),
[theme ownership](2026-08-26-issue-320-theme-mode-and-breakpoints.md),
[organizations](2026-11-07-feat-organizations.md), and
[submission](2026-08-14-264-connect-submit-to-storage.md).

Second-pass validation: application/server/test typechecks and changed-file
ESLint passed. The two new measured-width tests fail when width-based stacking
is removed and pass with the restored condition. Final complete-suite results
and native validation limits are recorded in the linked review.

## 2026-12-03 — fix: audit feedback and action hierarchy

**Purpose:** Keep action context visible during loading and make location recovery and organization refresh easier to identify.
**Change:** Shared buttons retain their labels during loading, the sighting summary names its available location action, and organization refresh uses a secondary button. See [history map](2026-10-26-feat-reports-history-map.md) for its related chooser and reflow changes.

## 2026-12-12 — refactor: keyboard handling and radio roles

**Purpose:** Keep focused fields clear of the keyboard under Android edge-to-edge, and announce required segmented controls as single choices.
**Change:** `KeyboardScreen` uses `react-native-keyboard-controller`'s `KeyboardAwareScrollView` on both platforms, under a root `KeyboardProvider`. It measures the focused input in window space, so callers no longer pass a header offset. A required `SegmentedControl` is a `radiogroup` of `radio` options with a checked state; optional controls stay buttons. The new native dependency needs a fresh dev build on Android and iOS.

## 2026-12-12 — fix: design review of PR #566

**Purpose:** Fix the clear placement, copy and token findings from a visual design review of the Settings, auth, Home and History changes.
**Change:** Capture Priority sits with the photo toggles, above the Developer Mode group. History cards and map pins share `catCountLabel`: "1 cat", "3 cats", "No cats", matching the photo count. The reticle bend ratio is the `reticle.bendRatio` theme token. Sign In's "no account" row wraps at large font sizes. See [history map](2026-10-26-feat-reports-history-map.md) for the History screens.

## 2026-12-12 — fix: dates follow the device's region

**Purpose:** Follow `ui-ux-standards.md`: dates use the device's locale, with US English only as a fallback.
**Change:** `formatDateTime`, `formatDate` and `formatTime` use the runtime's default locale, falling back to `en-US` when it has none. Explicit fields replace `dateStyle`, which Hermes lacks on older Android. The five-space gap between date and time is gone: History cards show the date over the time, and other places use the locale's own date-and-time join. `formatInlineDateTime` merged into `formatDateTime`.

## 2026-12-12 — fix: design review decisions

**Purpose:** Apply the owner's decisions on the open design review items for PR #566.
**Change:**

- Maps follow the app's theme mode on both platforms (`PlatformMap`), as `GlassSurface` does. Pin contrast on the dark map still needs a device check.
- Sign In, Register and Account Name fields have visible labels above them, not placeholder-only names. Password fields give `current-password` or `new-password` autofill hints. Field groups are spaced wider than a label is from its field.
- The Create screen status row reads "Recorded Location", "Enter Location" or "Edit Location", and "Date & Time Recorded" or "Time Unknown". Status and action labels use title case, the app's existing convention.
- Dates leave the year off for this year, as calendar and mail apps do: "Dec 5" this year, "Dec 5, 2025" before.
