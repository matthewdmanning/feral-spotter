# Annotate: pan the photo from the center dot (#585)

## Purpose

Dragging the photo under the bounding box already worked anywhere on the photo layer. The center dot sits on top of that layer in its own touch area, so a drag that began on the dot only fed its long-press and never moved the photo.

## Change

`src/features/annotate/hooks/useBoundingBoxFrame.ts`

- The photo pan is built by `createPhotoPan()`, so the photo and the dot each get their own Pan (one gesture object attaches to one detector).
- `dotGesture` is now `Gesture.Simultaneous(longPress, pan)`. The pan reuses the same translate clamp (`clampTranslate`, `maxTranslateForScale`) as the photo pan.
- Both pans keep `blocksExternalGesture(...)` on the four edge handles, so handle drags win.

Reading of the issue: "pan the image within the box" means moving the photo under the fixed, center-anchored box (the box never moves in this code).

## Dot behavior now

- Still hold on the dot for the hold duration: confirms, as before.
- Drag from the dot: the long-press fails once the finger moves past its max distance (10 dp), so it does not confirm, and the photo pans.
- A flick that starts on the dot can also trigger Not in Photo, the same as a flick on the photo.

## Verification

- Typecheck, eslint and related Jest pass.
- Not tested: gesture handling (no Jest coverage for it; see `docs/agents/testing.md`).
- Needs a device drive: drag from the dot pans without confirming; hold on the dot still confirms; handle drags do not move the photo.

## 2026-12-23 — fix

**Purpose:** Positioning drags that started on the dot could mark the photo Not in Photo (#603).
**Change:** The dot's pan no longer carries the flick; only the photo's own pan does. Details in [annotate polish](2026-08-09-annotate-polish.md).

## 2026-12-23 — extension

**Purpose:** The photo pan now also carries a forward swipe (#603), and a zoomed-in photo could blur (#602).
**Change:** A fast right-to-left swipe from the photo, never from the dot or a handle, skips the photo; details in [annotate polish](2026-08-09-annotate-polish.md). The Box Annotation `Image` sets `allowDownscaling={false}`. Sharpness and memory use at 16x are not device-checked.
