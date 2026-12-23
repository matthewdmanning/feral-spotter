---
topic: box-annotation-crop-frame
status: active
last_reviewed: 2026-12-23
governs:
  - src/features/annotate/hooks/useBoundingBoxFrame.ts
  - src/features/annotate/lib/boxResize.ts
  - src/features/annotate/lib/notInPhotoFlick.ts
  - src/features/annotate/hooks/useAnnotatePass.ts
  - src/features/annotate/components/EdgeBackSwipe.tsx
  - src/features/annotate/screens/annotate/index.tsx
derives_from: []
---

# Box Annotation Crop Frame Design Decision

## Context

- Box Annotation ("Box the Cat") crop frame — the center-anchored crosshair/box the user reshapes to draw a bounding box around a cat on the annotate screen (`useBoundingBoxFrame`).
- Edge handles — the four draggable controls (left, right, top, bottom) that reshape the crop frame's width or height independently.
- Center dot / Confirm control — long-press the center dot or tap Confirm to save the current frame and advance; unaffected by this decision.
- Carousel swipe navigation — the horizontal swipe gesture for moving between photos on the annotate screen.
- Forward swipe — a right-to-left swipe on the photo itself.
- Hardware back button — the Android back button/gesture, indistinguishable at the JS event level from an Android edge-swipe.
- iOS edge swipe — a rightward drag that starts at the left edge of the photo area, the top bar or the bottom buttons.
- "Done With This Cat" button — the control that ends the current cat's annotation pass; ends the pass without a cat when there is no active cat or no confirmed box yet.

## Design Specifications

- Default crop frame shape: a square, sized to a fraction of the shorter canvas axis. The user may reshape it afterward.
- Resize handles: one per edge (left, right, top, bottom). Dragging a handle changes only its own axis (half-width for left/right, half-height for top/bottom); the opposite edge mirrors automatically because the frame stays center-anchored.
- Handle position: inset from the box edge, sitting on the crosshair line inside the box — not straddling the border.
- Aspect ratio limit: neither axis may exceed a fixed ratio relative to the other (currently 3:1 in either direction).
- Resize bound: the frame cannot grow past the photo's own on-screen extent at the current zoom level.
- Photo gestures (pinch, pan, double-tap) reposition and zoom the photo underneath the frame, independent of handle drags — unchanged by the frame's resizability.
- The annotate screen's carousel does not scroll by swipe. Moving back happens through the Previous button, Back and the iOS edge swipe. Moving forward happens only through automatic advance on Confirm, Not in Photo and the forward swipe.
- Add a Cat starts a fresh pass on the first photo. Nothing from an earlier unfinished pass shows or carries over: its cat and boxes are dropped.
- Each photo shows the boxes of the cats already recorded, drawn in the photo's own pan and zoom. Each cat has one color from a fixed list of eight distinct colors (`catPalette` in `src/shared/config/themes.ts`). The color is set when the cat's first box or Not in Photo mark is saved, and never changes while the cat exists. Removing another cat does not change it. A removed cat's color is reused only after every color has been handed out once.
- Cancel leaves the pass from any photo. The hardware back button, the Android edge-swipe and the iOS edge swipe go to the previous photo, and leave from the first. Leaving drops the unfinished cat's boxes and returns to the screen Annotate covered.
- Leaving asks first, with the "Remove this cat?" warning, when the unfinished cat has any box or Not in Photo mark. Staying changes nothing. With nothing marked, leaving is immediate.
- Finishing a pass that has Not in Photo marks but no box asks first, with the "No box for this cat" warning. This applies to "Done With This Cat" and to marking the last photo. Staying keeps the marks. Agreeing drops them and leaves with no cat. With nothing marked, finishing is immediate.
- The iOS edge swipe area is a narrow strip on the left edge of the photo area, the top bar and the bottom buttons. It has a gap on the photo where the left resize handle can sit. Buttons in the strip still take taps. A drag that starts away from the edge never goes back. Screen readers do not see the strip.
- Zoom goes up to 16 times the fitted photo.
- Not in Photo by gesture takes a long, fast, mostly straight one-finger flick on the photo, not zoomed in: upward, or right to left (the forward swipe). A left-to-right swipe does nothing extra. A drag from the center dot or a handle never flicks.
- On a photo that already has this cat's box, the forward swipe keeps the box and moves on, as a confirmed box does. The Not in Photo button and the upward flick mark Not in Photo, box or not.
- A flick or forward swipe puts the photo back where the drag began, so a kept box still matches the frame on return.
- The Tutorial does not dim the screen: each step rings the real control it describes.

## Reason

- Square-only forced a bad fit for tall or wide cat poses; independent width/height lets the frame match the subject.
- Center-anchored, mirrored resize keeps the frame's center fixed on the crosshair the user is already aligning with the subject — a non-mirrored resize would drift the frame off-target with every drag.
- Handles sit on the crosshairs rather than the border because, at the edge, they were easy to trigger by accident alongside the carousel's swipe gesture and harder to grab precisely. The crosshair is a fixed, predictable landmark regardless of the frame's current size.
- The aspect ratio cap prevents a degenerate sliver-thin frame that would be useless as a crop region.
- Carousel swipe was disabled because it competed with handle-drag and pinch-zoom for the same touch input, causing accidental photo changes mid-resize. A forward swipe is offered instead as a quick Not in Photo. Its bar is high (long, fast, straight, one finger, not zoomed) so that positioning the photo does not trigger it.
- A forward swipe reads as "next photo", so it never erases a box already drawn. The upward flick and the button are explicit statements that the cat is absent.
- Recorded cats' boxes appear so the user can see which cats are already boxed and avoid boxing one twice. A color per cat tells them apart. The color is stored per cat, not computed from its position, so removing a cat never recolors the others.
- Back and an Android edge-swipe are the same event, and the iOS edge swipe matches it. Stepping back one photo at a time keeps a stray swipe from discarding a pass, while the first photo still has a way out.
- Leaving drops every mark of the unfinished cat at once, so it is confirmed first; an untouched pass has nothing to lose. Finishing with only Not in Photo marks loses them the same way, so it asks too.
