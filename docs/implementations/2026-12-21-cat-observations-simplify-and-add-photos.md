# Cat Observations: simplify, and a way back to Camera or File Picker

Issues: #583, #584, #586.

## Purpose

- #583: Cat Observations had no way to add photos. Going back reset the Sighting, so
  the user had to reach Sighting Details first.
- #584: say that photo capture mode selection is research-only.
- #586: a plainer Cat Observations screen.

## Change

- Cat Observations (`screens/cats/index.tsx`) has a secondary button, labelled by the
  existing Take More Photos or Select More Photos copy, from `usePhotoEntrypoints`
  (`addMoreAndReturn`). It reopens the source that started the draft.
- Camera: opened with the route param `returnTo=opener`. Done then calls
  `router.back()` instead of `dismissTo('/submission/create')`, so the screen below
  (Cat Observations, with its unsaved form) stays mounted. Without the param, Done is
  unchanged. Param name and value live in `shared/lib/navigation.ts`.
- File Picker: `pickFromLibrary({ stayOnScreen: true })` skips the navigate to
  Sighting Details after adding photos.
- Camera Close and Android Back already pop to Cat Observations.
- #584: the verbatim comment sits above `CameraModeStrip`.
- #586: removed the "Observed Cat" title and its Clear text button (the "Edit Cat" title
  remains when editing a saved cat). Clear is a primary `AppButton` below Save, with its
  confirm prompt. The picker header reads "Pictures" and its hint "Pictures this cat is
  in."; the two hint keys became one (`profilePicHint`).

## Test drive needed

Camera and File Picker round trips from Cat Observations, for both a new and an edited
cat; the unsaved form values must survive.

## 2026-12-23 — extension

**Purpose:** #596 punch list: #605 (copy, header, Clear color), #607 (both colors of a Two-Color cat), #608 (Uncertain everywhere), #609 (dropdown layout).
**Change:**

- #605: the picker hint reads "Choose this cat's profile picture."; a "Coat Pattern & Color" header; Clear is a new `warning` `AppButton` variant on new `onWarning`, `warningRim` and warning gradient tokens.
- #607: new optional field `second_color` (Black, Blue / Gray, Orange, Tabby, Uncertain), offered for Two-Color only. It is in the store, history cache, `metadata.json`, Sighting summaries and the organization allowlist. Changing the pattern drops both colors. Older cats load without it.
- #608: Age, Hair Length, Pattern, Color and Health offer Uncertain, which saves `unknown`. History and shared views now label that value "Uncertain" for these fields.
- #609: segmented controls are replaced by `Dropdown` (`shared/ui/molecules/`), which opens its options in `DialogShell`. Fields wrap in rows; each asks for the width of its longest text at the current font scale. The form is capped at `layout.contentMaxWidth`. `HierarchicalSegmentedControl` is removed. No dependency added.

Tests: `screens/cats/__tests__/flow.catObservationForm.model.test.tsx` (both colors save, reopen and drop; Uncertain raises no warning; cancel and Clear), `dropdownWidth.test.ts` (width follows font scale and option length), `summarizeCat.test.ts` (second color in summary and rows), `contrast.invariant.test.ts` (warning label), functions `domain.test.ts` (second color is shared).

Verification: typecheck, lint, Jest (app and functions). No device or emulator run.

Needs test drive: the layout in each form factor, both themes and at 200% text; screenshots for #609. `app.json` locks `orientation` to `portrait`, so phones cannot show landscape.

Deploy: the organizations function must be deployed before `second_color` reaches shared Sightings.

Related: [organization sharing](2026-11-09-feat-organization-sharing.md), [inset crop bubble](2026-08-06-cats-174-inset-crop-bubble.md).

## 2026-12-23 — Manage Photos button

**Purpose:** #610.
**Change:** a "Manage Photos" button below Clear. See [the note](2026-12-23-upload-queue-and-manage-photos.md).

## 2026-12-23 — fix

**Purpose:** Review of #614: field widths were guessed, and Manage Photos dropped edits.
**Change:** `Dropdown` sizes to its hidden option texts; `dropdownWidth.ts` is gone. Manage Photos asks before discarding a saved cat's unsaved edits (`useCatForm.isDirty`).
