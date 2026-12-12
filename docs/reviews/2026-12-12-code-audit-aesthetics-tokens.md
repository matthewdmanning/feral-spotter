# Code audit — aesthetics-tokens

Reviewed 2026-12-12 on `chore-merge-settings-ui-camera` at `9227619`. Scope:
`git diff origin/main...origin/chore-merge-settings-ui-camera -- src functions/src modules`
(146 files; `functions/src` and `modules` hold no UI). Lens ID `STYLE`. Static
review, read via `git show`; no test was run. Contrast ratios are not
recomputed except where stated; the changed UI uses only existing theme pairs.

## Summary

- Token discipline in the changed UI is good: no hex/rgb, numeric font size or
  raw icon size appears in the new `*.styles.ts` or JSX. Every new style uses
  `StyleSheet.create((theme, rt) => …)`, and the new Settings cards use
  `GlassSurface kind="card"` with no nested glass. The `ReportCard` `plain`
  variant inside the dialog correctly avoids a glass-in-glass card.
- Prior findings: STYLE-1 (Switch colours; `ToggleRow.tsx` `switchColors`),
  STYLE-2 (opacity tokens) and STYLE-4 (copy that narrates controls) are fixed
  in this branch. Do not re-report them. A stale `STYLE-4:` comment remains in
  `PreferencesScreen.tsx:89` (P3).
- Counts: 0 P1, 2 P2 (STYLE-1, STYLE-2), 1 P3 batch (STYLE-3), 1 test finding.
- Main risk: the `SegmentedControl` single-row rework zeroes the track
  padding, gap and option padding. Selected pills can touch the track edge and
  labels can touch the pill edge. The loading spinner in `AppButton` is
  absolutely positioned over the label area.

## Findings

### STYLE-1 — P2: Single-row SegmentedControl removes all inner spacing

**Where:** `src/shared/ui/atoms/SegmentedControl.styles.ts` (`rowSingle`,
`optionSingle`, `textSingle`) · **Basis:** source · **Confidence:** plausible
**Evidence:**

```ts
rowSingle: { flexWrap: 'nowrap', gap: 0, minWidth: '100%', paddingHorizontal: 0 },
optionSingle: { flexShrink: 1, minWidth: 0, paddingHorizontal: 0 },
textSingle: { width: '100%' },
```

The multi-row track keeps `gap: spacing.sm` and `padding: spacing.xs`, with
option padding. The one-row variant drops these on the horizontal axis, so
adjacent pills abut and the selected `selection` pill touches the
`borderStrong` rim on its first and last option. The label is `width: 100%`
with no option padding, so a wrapped label at large font sits flush to the pill
edge. The same control therefore has two spacing rhythms.
**Human path:** Settings → Preferences → Photos card, with the experimental
camera flag on (Capture Priority). Pick Speed, Balanced or Quality, and repeat
at the largest font size.
**Fix:** Keep `gap: theme.spacing.xs` and a small option `paddingHorizontal`
(e.g. `theme.spacing.xs`) on the single row. Give overflow the `ScrollView`,
not zero padding. Confirm on a device at fontScale 2.

### STYLE-2 — P2: AppButton loading spinner is positioned over the label

**Where:** `src/shared/ui/atoms/AppButton.styles.ts` `spinner`;
`AppButton.tsx` loading branch · **Basis:** source · **Confidence:** plausible
**Evidence:**

```ts
spinner: { position: 'absolute', end: theme.spacing.xs },
```

The spinner is absolute at 4dp from the end edge and is the same colour as the
label (`LABEL_COLOR_KEY`). The label is centred with `flexShrink: 1`, so a long
or enlarged label (flex1 columns, large font) extends to the button's
horizontal padding. The spinner then draws on top of its last characters in the
same colour. `size="compact"` (`paddingHorizontal: spacing.md`) and
`size="circle"` (column layout, `end` anchor, no vertical centring) have less
clearance. The default size is probably fine: `paddingHorizontal: xl` against a
20dp spinner starting at `xs`. Current `loading` callers all use the default
size, which is why this is plausible rather than confirmed. Keeping the label
visible while loading is the intent; the placement is the risk.
**Human path:** Settings → Privacy and Data → Download My Data at 2x font
scale, while the request runs.
**Fix:** Reserve the spinner's slot: render it as a flex child before the
label, in the same row as `icon` (as `icon` does, so it takes part in
`gap`). Replace `icon` with it while loading if the width must not change.

### STYLE-3 — P3 (batch)

- **Inconsistent same-role text.** `AccountScreen.tsx:63,78` shows "Signed in
  with …" in `styles.subtitle` (`bodySmall`, muted). `AccountScreen.tsx:95,122`
  shows the account email and the verification line in `styles.body` (`body`,
  text). Both are the card's read-only status line.
- **Inconsistent action sizing.** In the same Communications card, Subscribe
  and Unsubscribe are `size="compact"` (`:101-115`) when an address exists. The
  no-address field state uses a full default-size `AppButton` for the same
  Subscribe action (`:147-155`).
- **Inconsistent card rhythm.** The Preferences Appearance card puts a
  `divider` between the segmented control and its toggle
  (`PreferencesScreen.tsx:88`). The Photos card puts the Capture Priority
  segmented control straight after the toggles with no divider (`:124`).
- **Redundant titles.** The delete card in `AccountScreen.tsx:178` is titled
  `settingsCopy.account` ("Account"), the same word as the page header
  (`navigationCopy.settingsAccount`). Page titles for the three new pages live
  in `navigationCopy`, while the other new Settings copy lives in
  `settingsCopy`. `organizationCopy.membership.manage` is a lone `TextButton`
  with no icon, while the Policies links carry icons.
- **Dialog action convention.** The History spot chooser's Cancel
  (`feralReports/index.tsx`, `<AppButton variant="secondary">` in a plain
  `View`) differs from other `DialogShell` dialogs, which use `ButtonRow`
  (`PasswordResetDialog.tsx:27-42`).
- **Stale comment.** `PreferencesScreen.tsx:89` still reads
  `{/* STYLE-4: … */}`, an audit id with no meaning in the source.

## Test findings

### STYLE-T-1 — P3: SegmentedControl reflow tests assert style fields, not appearance

**Where:** `src/shared/ui/atoms/__tests__/SegmentedControl.reflow.test.tsx`
(`textSingle` `width: '100%'`, `minWidth >= 224`, `flexWrap: 'nowrap'`) ·
**Basis:** test-read · **Confidence:** confirmed
**Evidence:** The assertions pin the style values the implementation sets. The
test hand-mocks `useWindowDimensions` to force `fontScale: 2`. It would still
pass if STYLE-1 shipped (flush pills and labels) or if `minWidth` were set from
the wrong token. It cannot detect a visual regression; the file's own comment
says it is "renderer evidence only". No test renders the Settings pages in both
themes (`settingsPages.saveScope.test.tsx` and `flow.settingsHub.test.tsx` never
switch theme). The `plain` ReportCard border and `inTab` padding variants are
untested.
**Fix:** Keep the behavioural assertions (choice selectable, scroll to
selection). Drop or soften the style-field assertions, and check the spacing by
device run at fontScale 2 in both themes.

## Handoffs

- `review-navigation-ui`: `SegmentedControl.tsx` — the `onContentSizeChange`
  scroll-to-selection and the `ScrollView` wrapping a control that carries the
  `accessibilityLabel` on the inner row.
- `review-navigation-ui`: `feralReports/index.tsx` `handleSpotPress` — a spot
  with one Sighting that is neither `resume` nor `view` does nothing.
- `review-logic`: `useCommunications.ts` `submitField` — `saveEmailOptIn(true)`
  is not awaited after a successful send.

## Not reviewed

- Contrast ratios were not recomputed. The changed UI reuses existing
  text/fill pairs, and the new error text uses `colors.danger`
  (`#BA1A1A` on `#FFF8F4` light, `#FFB4AB` on `#18120C` dark; both well above
  4.5:1 by inspection).
- `functions/src` and `modules/`: no UI. Camera and submission test files that
  were only renamed or trimmed: no style content.
- Device rendering, glass fallback with reduced transparency, and native
  behaviour.

## Docs read

- `docs/agents/code-review-protocol.md`
- `docs/agents/project_instructions.md`
- `docs/reviews/2026-11-24-code-audit-aesthetics-tokens.md` — prior findings
  STYLE-1, 2, 4 confirmed fixed in this branch.
- Token vocabulary (via `git show`): `src/shared/config/themes.ts` (opacity,
  colours, `LABEL_COLOR_KEY`), `constants.ts`, `text.ts`.
- `docs/agents/code-review-protocol.md` area-records steps; `domain.md`,
  `testing.md`, `PROJECT_STRUCTURE.md` and `ui-ux-standards.md` were not
  re-opened for this run: the checks above did not need their rules beyond the
  token and glass conventions inferred from the code.
