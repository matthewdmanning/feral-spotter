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
