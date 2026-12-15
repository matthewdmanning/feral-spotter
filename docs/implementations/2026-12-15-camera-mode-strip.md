# Camera in-view mode strip

**Scope:** feature (native camera screen, Android)
**Issues/spec:** #570; builds on #571 (`onCameraFieldConditions`) and #569 (Night)
**Date:** 2026-12-15
**Branch/PR:** `feat/camera-in-view-mode-strip`

## Scope

**In scope:**

- [x] Mode strip above the shutter: Standard, Low light, Motion, Detail, Night.
- [x] Tap or horizontal swipe on the preview changes mode at once.
- [x] Unsupported modes hidden from `availableFieldConditions` (ready event and `onCameraFieldConditions`), with "unknown" handled.
- [x] Selected mode persisted in the settings store; reported in telemetry.

**Out of scope / not addressed:**

- Capture priority stays in Settings.
- iOS: it ignores field conditions, so the strip is not shown.
- A native zoom-state event to stop a zoomed one-finger pan from also swiping mode.

## Intent

**Purpose:** let a user switch to a field condition from the camera before the subject leaves.

## Design decisions and reasoning

### Modes are field conditions plus Standard

- **Decision:** `CameraMode = NativeFieldCondition | null`; null is Standard.
- **Reason:** capture priority is a standing preference and keeps its Settings home.

### Unknown availability offers everything

- **Decision:** no report yet means every mode is offered; the latest list from either event replaces the earlier one; a flip clears it.
- **Reason:** the first ready event can omit `night` while the extensions manager is unsettled. Hiding it for good would lose it; `night` falls back to `low_light` natively anyway.

### Stored choice vs. what ran

- **Decision:** the stored mode is never erased by availability. If it cannot run, the strip highlights the ready event's `fieldCondition`.
- **Reason:** the choice should return where it can run, and the strip must not claim a mode that did not.

### Build variable

- **Decision:** `EXPO_PUBLIC_CAMERA_FIELD_CONDITION` is the first-run default in `DEFAULT_SETTINGS`; the stored choice wins, Standard included (persisted null overrides it through `merge`).
- **Related decision:** [camera-mode-strip](../agents/ui-ux/current-state/camera-mode-strip.md)

### Swipe vs. zoom and shutter

- **Decision:** a one-finger `Pan` (min 16dp horizontal start, 64dp to count) runs simultaneously with the native view and focus tap. Pinch uses two fingers and never reaches it. The strip and shutter are outside the preview gesture.
- **Update:** the native view now reports crossing 1x (`onCameraZoomChange`) and the swipe is off while zoomed.

## What shipped

- `lib/cameraModes.ts`: pure offered/shown/neighbour logic.
- `hooks/useCameraModes.ts`: state and actions; composed into `useNativeCameraCapture`, which drops the ready flag on a mode change (the session rebinds) and clears the report on flip.
- `screens/camera/CameraModeStrip.tsx`, styles, `cameraCopy.fieldModes` and a11y copy.
- `camera_field_condition` setting; `camera_mode_selected` event; `field_condition_selected` on `photo_captured`.

## Tests

- `lib/__tests__/cameraModes.test.ts`: unknown offers all (Night not lost); unreported modes hidden; ran-mode fallback; swipe clamps at the ends.
- `hooks/__tests__/useCameraModes.test.ts`: stored Night survives a ready event without it and returns on the late event; pick persists, reports, rebinds once; stepping skips hidden modes; iOS passes no condition.
- `screens/camera/__tests__/CameraModeStrip.test.tsx`: renders given modes only, selected state, tap selects.

## Verification

- Run: eslint, prettier, `npm run typecheck`, camera-control and settings Jest suites.
- UNVERIFIED: no device pass. Layout, enlarged text, both themes, swipe feel, pinch/swipe separation, rebind on mode change.

## 2026-12-15 — Changes after review

**Purpose:** fix the findings of the PR #572 code audits (logic, MVVM, navigation, aesthetics).

**Change:**

- Picks and swipes are ignored while a photo is being taken or the camera is not ready; the strip is dimmed, `pointerEvents` none and disabled for a screen reader (the LegacyCameraScreen precedent). The Pan honours `success`, so a cancelled drag does nothing.
- New `onCameraZoomChange { zoomed }` from the Android view (Kotlin adapter only, using the core's existing `onViewZoomChanged`; sent on crossing 1x, including on reset). The swipe is off while zoomed. `camera-pinch-zoom.md` claimed a one-finger pan and a zoom map that the code does not have; corrected.
- `onCameraError` after a pick reverts to the previous mode (`useCameraModes.handleError`); a failure with nothing pending does not revert, so it cannot loop.
- `select` compares with the mode the strip shows; `field_condition_previous` is the chosen mode.
- The build variable is no longer persisted. `camera_field_condition` is optional (absent = never chosen, null = Standard); effective mode is the pick, else `CAMERA_FIELD_CONDITION`. The persisted value is validated in `merge` with `asFieldCondition`. Documented in `docs/agents/builds.md`.
- `swipeStep` (64dp, direction) moved to `lib/cameraModes.ts`; the screen reads `step` through a ref so the gesture is not rebuilt; equal reports keep the `modes` identity.
- `useNativeCameraCapture` returns `handleFieldConditions`, `handleCameraZoomChange`, `handleCameraError`; the screen gets `cameraModes = { supported, modes, selected, select, step, disabled }`.
- Strip: 8dp chip padding and 4dp gaps; edge bands mark hidden chips; re-centres only when the selection changes; selection haptic and pressed feel as SegmentedControl.
- Until availability is known Night is not offered unless it is the chosen mode, so it does not appear then vanish.
- Tests: `useNativeCameraCapture.modes.test.ts` (ready flag, flip, late Night, disabled, zoom, error revert, `photo_captured`), `NativeCameraScreen.modeSwipe.test.tsx` (RNGH `fireGestureHandler`: swipe, short drag, cancelled drag), settings merge cases, `swipeStep` and strip cases.

**Still unverified (device only):** the Kotlin zoom event compiles in CI only; chip widths at 360dp at 1.0x and 1.3x; the edge band look in both themes; CameraX behaviour when a bind fails after a pick; swipe versus pinch feel; a short device with a full thumbnail strip.
**Follow-up:** a true edge fade needs `expo-linear-gradient` (not installed). The unistyles mock does not switch themes, so the strip style test checks the theme the runtime reports.
