# Code audit — aesthetics-tokens (STYLE), PR #572

Reviewed 2026-12-15 on `feat/camera-in-view-mode-strip` at `8048fb2`. Scope: CameraModeStrip.tsx, chip styles in `screens/camera/index.styles.ts`, `cameraCopy` additions in `src/shared/config/text.ts`, `docs/agents/ui-ux/current-state/camera-mode-strip.md`, `CameraModeStrip.test.tsx`.

## Summary

- Token use is clean: no raw hex, sizes or radii in the new styles. Chips use `surface`, `border`, `accent`, `accentText`, `text`, `controlHeight.touchTarget`, `radius.full`, `spacing.*`, `layout.gutter` and `textVariants.label`. Styles are built with `StyleSheet.create((theme) => …)`.
- Solid-vs-glass is correct: solid chips over the live preview, reusing the `cameraChip` recipe, with the reason recorded in the styles and the doc. Copy is central in `cameraCopy`.
- Contrast of text on its fill passes in both themes (computed below). Boundary contrast of unselected chips against the scene is weak (P3).
- Open concerns: the row is likely wider than a phone at default text size (P2, plausible); the tests never check the selected-chip visuals (P2).
- Counts: P1 0, P2 2, P3 3.

Computed ratios (theme values):

| Pair                                                     | Ratio       |
| -------------------------------------------------------- | ----------- |
| dark `text` #EEE0D4 on `surface` #251E17                 | 12.73       |
| dark `accentText` #2F3300 on `accent` #B4BD58            | 6.50        |
| light `text` #211A13 on `surface` #FFFFFF                | 17.19       |
| light `accentText` #FFFFFF on `accent` #5C6300           | 6.48        |
| dark chip `surface` vs black preview / `border` vs black | 1.28 / 2.24 |
| light `border` #D7C3B0 on white `surface`                | 1.70        |

## Findings

### STYLE-1 — P2: five 48dp chips with 16dp padding probably exceed the screen width, so the strip always scrolls with no overflow cue

**Where:** `src/features/camera-control/screens/camera/index.styles.ts:99-107`, `CameraModeStrip.tsx` (`centreSelected`, chip `onLayout`) · **Basis:** source (estimate, no device pass) · **Confidence:** plausible
**Evidence:** `paddingHorizontal: theme.spacing.lg` per chip, `gap: theme.spacing.sm`, label variant 16sp bold. Estimated about 410dp of chips plus 32dp gutters, against a 360-412dp phone. Each chip's `onLayout` calls `centreSelected()` when selected, and `centreSelected` also runs from an effect, each with `animated: true`.
**Human path:** open the camera on a 360dp Android phone at default text size. The row is wider than the screen, so the outer chips are clipped with no fade or peek to say it scrolls. The doc and the code comment frame scrolling as an enlarged-text case only. A tap or swipe re-centres with an animation that restarts on layout passes.
**Fix:** use `spacing.md` chip padding (labels carry the width, height stays 48), or drop `minWidth` and confirm on a 360dp device. Add an edge fade or let the clipped chip peek. Document the default-scale width in the current-state doc once measured. Test on a 360dp device at 1.0x and 1.3x.

### STYLE-2 — P3: unselected chip boundary is weak against the live preview in both themes

**Where:** `index.styles.ts:13-17` (`cameraChip`), used by `modeChip` at `:106` · **Basis:** source (computed) · **Confidence:** confirmed
**Evidence:** `borderColor: theme.colors.border`. Dark chip fill is 1.28:1 against a black scene and `border` 2.24:1. Light `border` on a white chip is 1.70:1. Text on the fill passes, and the label identifies the control, so this is a legibility risk over very dark or very bright scenes, not a failure of text contrast.
**Fix:** none required for text. If the field drive shows chips vanishing at night, add a camera-specific border token in `themes.ts` and use it in `cameraChip` for all camera controls, not only here. The chips are a wide row of unselected chips, so they are the most visible case.

### STYLE-3 — P3: the style comment says selection reads "without colour alone", but unselected chips also carry a border and the selected one differs only by fill colour

**Where:** `index.styles.ts:108-109` · **Basis:** source · **Confidence:** confirmed
**Evidence:** "Selection is a filled accent chip, so it reads without colour alone: the unselected chips are outlined surface." `modeChipSelected` swaps `backgroundColor` and `borderColor` to `accent`; `cameraChip` already gives every chip a border. The difference is luminance (accent vs surface 8.1:1 dark, 6.5:1 light), which holds for colour-blind users. The comment is inaccurate, not the design.
**Fix:** reword the comment to say selection differs by fill luminance. Keep the claim in the doc equally narrow.

### STYLE-4 — P3: no pressed feedback on chips

**Where:** `CameraModeStrip.tsx` `<Pressable style={[styles.modeChip, …]}>` · **Basis:** source · **Confidence:** confirmed
**Evidence:** the style is a static array, not a function of `pressed`. Other camera controls may share this; check `CameraChrome.tsx`. A mode change rebinds the session and the shutter waits for ready, so the user gets no immediate cue on tap besides the fill moving.
**Fix:** match whatever the other camera buttons do (an opacity step from `theme.opacity`), or state in the doc that none is used.

### STYLE-5 — P3: vertical budget on small screens

**Where:** `index.styles.ts:91` (`modeStrip` `marginBottom: spacing.md`), `NativeCameraScreen.tsx` bottom bar · **Basis:** source · **Confidence:** plausible
**Evidence:** the bar now stacks thumbnail strip (xl gap), mode strip (48 + md gap) and shutter (78) above the bottom inset. About 60dp more of the preview is covered. Rhythm itself is fine: the mode strip groups with the shutter (md) and the thumbnail strip keeps its xl gap.
**Fix:** check on a short device (about 640dp tall) with a full thumbnail strip. Hide the strip while burst or capture is in progress if it crowds.

## Test findings

### STYLE-T-1 — P2: no test covers the selected-chip visuals or the theme

**Where:** `src/features/camera-control/screens/camera/__tests__/CameraModeStrip.test.tsx` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** assertions are role, name and `checked` only. Replacing `isSelected && styles.modeChipSelected` and `modeChipTextSelected` with nothing, or setting `accentText` to `text`, keeps the test green. The fill, `accentText` and the 48dp minimum are the visible contract in the doc. The test never switches theme.
**Fix:** use `react-native-unistyles/mocks` as the repo does, render with the light and dark themes, and assert the selected chip's flattened style (`backgroundColor` = theme `accent`, text colour = `accentText`, `minHeight` 48) against the unselected chip's. Keep the existing behaviour assertions.

### STYLE-T-2 — P3: scroll-centring logic has no test

**Where:** `CameraModeStrip.tsx` `centreSelected` · **Basis:** test-read · **Confidence:** plausible
**Evidence:** the selected chip must stay visible with enlarged text, per the doc. A mutation that never calls `scrollTo` passes. Cheap to cover by firing `onLayout` events and asserting `scrollTo` on the ScrollView ref mock; skip it if that needs heavy mocking, and rely on the device pass.

## Handoffs

- `review-navigation-ui`: `NativeCameraScreen.tsx` one-finger `Pan` with `Gesture.Simultaneous` while zoomed can also change mode (already listed as a known gap in the doc).
- `review-logic`: `CameraModeStrip.tsx` `useEffect(centreSelected, [centreSelected, modes])` plus `onLayout` re-centring may fire repeatedly.

## Not reviewed

- Device rendering (the implementation note marks it UNVERIFIED); chip widths are estimates.
- Hooks, `cameraModes.ts`, analytics and settings-store changes (other lenses).
- No Jest run (`node_modules` state not checked).

## Docs read

- `docs/agents/code-review-protocol.md`, `docs/agents/ui-ux-standards.md` (glass and camera sections).
- `src/shared/config/themes.ts` (spacing, controlHeight, color pairs), `text.ts` (cameraCopy diff), `constants.ts` (diff).
- `docs/agents/ui-ux/current-state/camera-mode-strip.md`, `docs/implementations/2026-12-15-camera-mode-strip.md`.
- Latest prior audit listed: `docs/reviews/2026-11-24-code-audit-aesthetics-tokens.md` (not re-reported). The domain.md, testing.md and PROJECT_STRUCTURE.md reading was brief and not exhaustive.
