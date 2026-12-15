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
- **Known gap:** while zoomed, a one-finger pan can also change mode (JS does not know the zoom).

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
