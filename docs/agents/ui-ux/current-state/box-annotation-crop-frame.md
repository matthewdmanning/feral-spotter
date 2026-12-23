---
topic: box-annotation-crop-frame
status: active
last_reviewed: 2026-12-23
governs:
  - src/features/annotate/hooks/useBoundingBoxFrame.ts
  - src/features/annotate/lib/boxResize.ts
  - src/features/annotate/screens/annotate/index.tsx
derives_from: []
---

# Box Annotation Crop Frame Design Decision

## Context

- Box Annotation ("Box the Cat") crop frame — the center-anchored crosshair/box the user reshapes to draw a bounding box around a cat on the annotate screen (`useBoundingBoxFrame`).
- Edge handles — the four draggable controls (left, right, top, bottom) that reshape the crop frame's width or height independently.
- Center dot / Confirm control — long-press the center dot or tap Confirm to save the current frame and advance; unaffected by this decision.
- Carousel swipe navigation — the horizontal swipe gesture for moving between photos on the annotate screen.
- Hardware back button — the device back button/gesture, indistinguishable at the JS event level from an edge-swipe.
- "Done With This Cat" button — the control that ends the current cat's annotation pass; falls back to the abandon-pass flow itself when there's no active cat or no confirmed boxes yet.

## Design Specifications

- Default crop frame shape: a square, sized to a fraction of the shorter canvas axis. The user may reshape it afterward.
- Resize handles: one per edge (left, right, top, bottom). Dragging a handle changes only its own axis (half-width for left/right, half-height for top/bottom); the opposite edge mirrors automatically because the frame stays center-anchored.
- Handle position: inset from the box edge, sitting on the crosshair line inside the box — not straddling the border.
- Aspect ratio limit: neither axis may exceed a fixed ratio relative to the other (currently 3:1 in either direction).
- Resize bound: the frame cannot grow past the photo's own on-screen extent at the current zoom level.
- Photo gestures (pinch, pan, double-tap) reposition and zoom the photo underneath the frame, independent of handle drags — unchanged by the frame's resizability.
- The annotate screen's carousel does not respond to horizontal swipe. Moving between photos happens only through the Previous button and automatic advance on Confirm / Not in Photo.
- Add a Cat starts a fresh pass on the first photo. Nothing from an earlier unfinished pass shows or carries over: its cat and boxes are dropped.
- Each photo shows the boxes of the cats already recorded, drawn in the photo's own pan and zoom. Each cat has one color from a fixed list of eight distinct colors (`catPalette` in `src/shared/config/themes.ts`). The color is set when the cat's first box or Not in Photo mark is saved, and never changes while the cat exists. Removing another cat does not change it. A removed cat's color is reused only after every color has been handed out once.
- Cancel leaves the pass from any photo. The hardware back button (and the Android edge-swipe) goes to the previous photo, and leaves from the first. Leaving drops the unfinished cat's boxes and returns to the screen Annotate covered.
- Zoom goes up to 16 times the fitted photo.
- Not in Photo by gesture takes a long, fast, mostly upward one-finger flick on the photo, not zoomed in. A drag from the center dot never flicks.
- The Tutorial does not dim the screen: each step rings the real control it describes.

## Reason

- Square-only forced a bad fit for tall or wide cat poses; independent width/height lets the frame match the subject.
- Center-anchored, mirrored resize keeps the frame's center fixed on the crosshair the user is already aligning with the subject — a non-mirrored resize would drift the frame off-target with every drag.
- Handles sit on the crosshairs rather than the border because, at the edge, they were easy to trigger by accident alongside the carousel's swipe gesture and harder to grab precisely. The crosshair is a fixed, predictable landmark regardless of the frame's current size.
- The aspect ratio cap prevents a degenerate sliver-thin frame that would be useless as a crop region.
- Carousel swipe was disabled because it competed with handle-drag and pinch-zoom for the same touch input, causing accidental photo changes mid-resize. Navigation is already fully covered by the Previous button and confirm-driven auto-advance, so the swipe gesture added risk without adding capability.
- Recorded cats' boxes appear so the user can see which cats are already boxed and avoid boxing one twice. A color per cat tells them apart. The color is stored per cat, not computed from its position, so removing a cat never recolors the others.
- Back and an edge-swipe are the same JS event. Stepping back one photo at a time keeps a stray swipe from discarding a pass, while the first photo still has a way out (#604).
