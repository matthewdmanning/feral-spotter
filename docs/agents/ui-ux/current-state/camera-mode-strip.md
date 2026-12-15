---
topic: camera-mode-strip
status: active
last_reviewed: 2026-12-15
governs:
  - src/features/camera-control/screens/camera/CameraModeStrip.tsx
  - src/features/camera-control/screens/camera/NativeCameraScreen.tsx
  - src/features/camera-control/hooks/useCameraModes.ts
  - src/features/camera-control/lib/cameraModes.ts
  - src/features/settings/hooks/useSettingsStore.ts
  - src/shared/config/text.ts
derives_from: ['#570']
---

# Camera Mode Strip

## Context

- Light and subject change fast in the field. Field conditions had no UI; only a build variable chose one.
- Capture priority (Speed, Balanced, Quality) stays in Settings. See `camera-capture-priority.md`.

## Design Specifications

- A horizontal row of mode chips sits above the shutter row and below the thumbnail strip, on the native camera screen.
- Modes, in order: **Standard** (no field condition), **Low light**, **Motion**, **Detail**, **Night**. Names come from `cameraCopy.fieldModes`.
- The selected chip is filled with the accent colour and accent text; the others are outlined solid surface chips. The row scrolls and keeps the selected chip centred, so enlarged text does not hide it.
- Tap a chip, or swipe left or right on the preview, to change mode. Swipe left moves to the next mode, right to the previous. The change applies at once; the camera stays open and the session rebinds, so the shutter waits for the next ready event.
- Each chip is at least 48dp high and wide, with 8dp between chips. It has role radio, the label "<mode> mode" and a selected (checked) state. The row is a radio group named "Camera mode".
- Chips are solid surface colour, not glass, because glass over the live preview freezes (see `index.styles.ts`).
- The strip is Android only. The iOS view ignores field conditions, so the strip is not shown there.
- Availability: the strip offers every mode until the view reports. Then it offers the modes in the latest `availableFieldConditions` (ready event or `onCameraFieldConditions`). Standard is always offered. Night is not hidden for good: a late `onCameraFieldConditions` adds it. A camera flip clears the report until the new ready event.
- Persistence: the choice is stored in the settings store (`camera_field_condition`; null is Standard). `EXPO_PUBLIC_CAMERA_FIELD_CONDITION` seeds the first-run default only; any stored choice, Standard included, wins.
- If the stored mode cannot run (for example Night on a device without it), the strip highlights the condition the ready event says ran. The stored choice is kept and applies again where it can run.
- Telemetry: `camera_mode_selected` on each change (`field_condition_selected`, `field_condition_previous`). `photo_captured` carries `field_condition_selected`; `field_condition` (what ran) stays in the performance-check fields.

## Reason

- A field user must change mode before the cat leaves, without leaving the camera.
- Standard keeps a way back to the tuned capture without a field condition.

## Known gaps

- A one-finger swipe is also a pan while the preview is zoomed. The native view does not tell JS its zoom, so a long horizontal pan while zoomed can also change mode. Two-finger pinch never triggers it. Follow-up: a native zoom-state event.
- Not driven on a device yet.
