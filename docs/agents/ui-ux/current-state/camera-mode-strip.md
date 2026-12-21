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
- The selected chip is filled with the accent colour and accent text; the others are outlined solid surface chips, so the two differ by fill luminance as well as hue. Chips give the selection haptic on press and the same pressed feel as SegmentedControl.
- The row scrolls when it is wider than the screen. It puts the selected chip in view on first layout without animation, then centres it only when the selection changes (a list update or a manual scroll is left alone). A dimmed edge band on a side marks more chips beyond it.
- Tap a chip, or swipe left or right on the preview, to change mode. Swipe left moves to the next mode, right to the previous. The change applies at once; the camera stays open and the session rebinds, so the shutter waits for the next ready event.
- The swipe is a one-finger drag of at least 64dp that finishes normally (`swipeStep`); a cancelled drag, such as a second finger landing, does nothing.
- Picks and swipes do nothing while a photo is being taken or the camera is not ready (a mode change rebinds the session and would fail a capture in flight). The strip is dimmed and its chips are disabled for a screen reader. The swipe also does nothing while the preview is zoomed (see Known gaps for the zoom event); a chip tap still works and rebinding resets the zoom.
- If the bind a pick caused fails (`onCameraError`), the stored choice goes back to the mode that was running so the camera recovers.
- Each chip is at least 48dp high and wide, with 8dp horizontal padding and 4dp between chips, chosen so five labels come close to fitting a 360dp phone at 1.0x text. Not measured on a device. It has role radio, the label "<mode> mode" and a selected (checked) state. The row is a radio group named "Camera mode".
- Chips are solid surface colour, not glass, because glass over the live preview freezes (see `index.styles.ts`).
- A small chip above the strip names the file the chosen mode saves. See `camera-file-type.md`.
- The strip is Android only. The iOS view ignores field conditions, so the strip is not shown there.
- Availability: until the view reports, the strip offers every mode except Night, unless Night is the chosen mode. Night is the one mode that can turn out missing, and showing it then removing it would move chips under the thumb; if it is available it is added when the view says so. Then it offers the modes in the latest `availableFieldConditions` (ready event or `onCameraFieldConditions`). Standard is always offered. Night is not hidden for good: a late `onCameraFieldConditions` adds it. A camera flip clears the report until the new ready event.
- Persistence: the choice is stored in the settings store (`camera_field_condition`; null is Standard). `EXPO_PUBLIC_CAMERA_FIELD_CONDITION` is a default only (see `docs/agents/builds.md`): it is never saved. The setting stays absent until the user picks; the effective mode is the pick, Standard included, otherwise the default. A persisted value this build does not know counts as never picked.
- If the stored mode cannot run (for example Night on a device without it), the strip highlights the condition the ready event says ran. The stored choice is kept and applies again where it can run.
- Telemetry: `camera_mode_selected` on each change (`field_condition_selected`, `field_condition_previous`). `photo_captured` carries `field_condition_selected`; `field_condition` (what ran) stays in the performance-check fields.

## Reason

- A field user must change mode before the cat leaves, without leaving the camera.
- Standard keeps a way back to the tuned capture without a field condition.

## Known gaps

- The zoom-state event (`onCameraZoomChange`) is new and not compiled or driven on a device yet.
- Not driven on a device yet.
