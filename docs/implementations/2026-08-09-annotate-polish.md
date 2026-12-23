# Annotate: UI and gesture polish (#204)

## What shipped

1. **`Boxing Complete` label centered** (`src/screens/submission/annotate/index.styles.ts`): added `textAlign: 'center'` to `navBtnPrimaryText`. The button has no horizontal padding and shares a row with two other buttons (`flex: 1` each, ~107px wide on a 390px-wide screen after the pill button and gaps) — "Boxing Complete" at `fontSize: 15, fontWeight: '700'` is wide enough to wrap to two lines, and an un-centered second line was the actual defect (the button itself, via `alignItems/justifyContent: 'center'`, was already centering a single line).
2. **`Back` → `Previous`** (`src/screens/submission/annotate/index.tsx`): label text changed from `"← Back"` to `"← Previous"`.
3. **Photo drag constrained to the center crosshair** — new pure module `src/lib/annotate/panClamp.ts` (`halfExtentOnScreen`, `maxTranslateForScale`, `clampTranslate`), wired into `pan.onUpdate` and `pinch.onUpdate` in `src/hooks/useBoundingBoxFrame.ts`. Derivation: the image's on-screen half-extent from its own center is `(imgSize * baseScale) / 2` at `scale=1`; the canvas center (crosshair) stays inside the image's bounds exactly while `|translate| <= scale * halfExtent`. Re-clamped on pinch too, so zooming out doesn't push an already-panned-to-the-limit photo out of bounds.
4. **Swipe-up triggers "Not in Photo"** — net new (grepped first; nothing like this existed before this issue). Added `onNotInPhoto` to `useBoundingBoxFrame`'s pan `onEnd`: fires when not zoomed in, `translationY < -40`, and `velocityY < -800` (`NOT_IN_PHOTO_SWIPE_VELOCITY` in `BOUNDING_BOX_FRAME_TUNABLES`, alongside the existing gesture tunables — a named source constant, not a runtime setting; "configurable" is satisfied the same way `MIN_SCALE`/`HOLD_DURATION_MS`/etc. already are). Threaded through `AnnotateCarouselItem` → `annotate/index.tsx`'s existing `handleNotInPhoto`, gated on `activeCatId` to mirror the button's own `disabled={!activeCatId}`.

## Known tension (documented, not resolved)

Item 3's clamp and item 4's fling share the same `pan` gesture. On the _non-fitting_ axis of a contain-fit photo (e.g. a wide photo in a tall canvas), `halfExtentY` is small, so `userTranslateY` can pin well before a real upward flick's finger travel completes — the photo visually stops moving under the finger while the flick is still in progress. This doesn't break the fling (the threshold checks read the gesture's own `translationY`/`velocityY`, not the clamped shared value, so triggering is unaffected), but it may _feel_ like the photo jammed rather than register as a deliberate gesture. Could not verify feel without a device. If on-device testing shows this is a real problem, the fix is to stop sharing state between the clamp and the fling — a separate `Gesture.Fling().direction(Directions.UP)` composed via `Gesture.Race` with `pan`, rather than layering the fling onto the same gesture that owns the clamped translate.

Also unverified: whether a fast double-tap could leak into the fling threshold, since `photoGesture = Gesture.Simultaneous(pinch, pan, doubleTap)` runs all three together. Added a `translationY < -40` displacement floor alongside the velocity check specifically to rule this out, but didn't confirm on-device that a real double-tap's `velocityY` stays under it.

## Tests

- `src/lib/annotate/__tests__/panClamp.test.ts` — the three pure clamp functions in isolation, plus an end-to-end case (pinch-zoom-out re-clamping an existing at-the-limit translate). This is the only part of items 3/4 that's actually testable — worklets have no native init in Jest, which is also why the pure math lives in its own module with no reanimated import (mirrors `src/lib/insetCrop/diameter.ts`'s split from `InsetCropBubble`).
- No test for items 1/2 (styling/copy) or item 4's gesture wiring itself — gesture feel isn't something Jest can exercise; see verification table below.

## Verification

| Criterion                     | Status                                                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `Boxing Complete` centered | Verified by layout math (button width vs. text width), not an on-device screenshot                                                                                          |
| 2. `Back` → `Previous`        | Verified by inspection (literal string change)                                                                                                                              |
| 3. Drag clamp                 | Clamp math unit-tested; actual drag feel on-device unverified                                                                                                               |
| 4. Swipe-up gesture           | Implemented, wired, gated; **not verified on device** — velocity/displacement thresholds are untuned starting points, and the item-3/item-4 interaction above is unresolved |

- `npx tsc --noEmit` — clean
- `npx eslint` on all changed files — clean
- `npx jest` — 120/120 passing (full suite, no regressions)
- Issue is labeled `needs-physical-device`; none of items 3/4 have had that pass yet.

## 2026-11-23 — extension

**Purpose:** Annotate with no photos left had only "Go back" (`router.back()`), which broke `catPass`'s named-destination rule (#203) and kept the unfinished cat's boxes (#503).
**Change:** Annotate never shows empty. Entry checks photos first: `startCatPass()` refuses with none, and Cat List's auto-skip needs photos. Removing the last photo ends the pass on Cat List (`leaveEmptyPass()`). Cat List then asks (`workflows/photo-entry/hooks/useNoPhotosPrompt.ts`): Take Photos or Upload Photos (the draft's source, kept in new `usePhotoStore.last_source`), Just Describe (Cat Form), then Back to Cat List when cats exist, else Cancel Sighting (Reset confirm). It asks on open with no photos and on refocus after the last photo went; a teardown while focused asks nothing. "Add more" labels also use `last_source`. Copy: `noPhotosCopy` in `shared/config/text.ts`. Landing param renamed `removed` → `noAutoSkip`. Test: `flow.noPhotosPrompt.test.tsx` (real router and real Annotate, 7 cases); fixtures that annotate now seed a photo.

## 2026-11-24 — fix

**Purpose** — Returning from Cat Form could reopen the dismissed empty-photo prompt even when the photo count never changed (#506).

**Change** — An already-open Cat List re-arms the prompt when its last photo goes away while another screen is active. The flow test covers returning to an already-empty Cat List and the library draft’s Just Describe path.

## 2026-12-23 — fix: leave Box Annotation (#604)

**Purpose:** Annotate had no Cancel and swallowed Back on every photo, so a user who tapped Add a Cat could not leave.
**Change:** Cancel (top bar) leaves from any photo. Back steps to the previous photo and leaves from the first. Both call `leaveAnnotate()` (`catPass.ts`): drop the unfinished cat's boxes and absence marks, then `router.back()` (Home when there is nothing to go back to). A future entry point, such as Manage Photos (#610), gets the same leave path by pushing Annotate over itself; `leaveAnnotate()` keeps boxes of a cat already saved, so a pass that edits a saved cat needs its own cleanup. iOS has Cancel only: the stack swipe stays off. Tests: `flow.leaveBoxAnnotation.model.test.tsx`, `flow.annotatePassCarouselNav.model.test.ts`. Not device-driven.

## 2026-12-23 — fix: Tutorial visuals (#601)

**Purpose:** The walkthrough showed text over a dark screen. No visual had ever been built: `TutorialOverlay` drew only a text card on a full-screen scrim (65% dark in the dark theme).
**Change:** The scrim is gone and each step rings the real control it names (`TutorialStep.highlight`): crop box, photo area, edge handles, center dot and Done With This Cat. The card is opaque and sits away from the ringed control; Skip moved into it. No sample photo, no new dependency. Test: `flow.tutorialHighlights.model.test.tsx`. Ring placement and card overlap need a device drive.

## 2026-12-23 — extension: more zoom (#602)

**Purpose:** Small or distant cats could not be framed tightly.
**Change:** `MAX_SCALE` 8 → 16, so the smallest crop at full zoom is half as wide. Tests: `boundingBoxFrame.test.ts`, `useBoundingBoxFrame.framing.test.ts`. Image sharpness at 16x is not device-checked.

## 2026-12-23 — fix: Not in Photo flick too easy (#603)

**Purpose:** The flick shares its pan with positioning the photo, and fired after 40 dp of upward travel.
**Change:** `lib/notInPhotoFlick.ts` requires one finger, no zoom, upward travel of at least the larger of 120 dp and 30% of the canvas height, sideways travel no more than half of it, and 1000 dp/s. A drag from the center dot no longer flicks (changes the [#585 behavior](2026-12-21-annotate-pan-from-dot.md)). Test: `notInPhotoFlick.test.ts`. Thresholds are untuned: needs a device drive in portrait and landscape.

## 2026-12-23 — fix: warn before leaving, and swipe back on iOS (#604)

**Purpose:** Cancel and Back on the first photo dropped every box without asking, and iOS had no back swipe: a `fullScreenModal` cannot be dismissed by gesture.
**Change:** `useAnnotatePass.ts` shows the "Remove this cat?" dialog when the unsaved cat has a box or Not in Photo mark, then calls `leaveAnnotate()` unchanged; an unmarked pass leaves at once. New `components/EdgeBackSwipe.tsx` (iOS only, hidden from screen readers): a narrow left-edge strip over the photo area, split around the left resize handle, that calls the same `handleBack` as Android Back. It replaces "iOS has Cancel only" in the entry above. Tests: `flow.leaveBoxAnnotation.model.test.tsx`, `flow.annotatePassCarouselNav.model.test.ts`. Not device-driven: edge swipe on iOS, and the dialog over the modal.

## 2026-12-23 — extension: forward swipe for Not in Photo (#603)

**Purpose:** A forward swipe is to have the same effect as Not in Photo.
**Change:** `isForwardSwipe` (`lib/notInPhotoFlick.ts`) applies the upward flick's limits to the horizontal axis, with the distance scaled to the canvas width. The photo pan reports it through its own `onForwardSwipe`, because a box already on the photo is kept (`handleForwardSwipe`), while the button and the upward flick still mark Not in Photo. Either flick puts the photo back where the pan began, so a revisited photo still lines up with its kept box. Tests: `notInPhotoFlick.test.ts`, `useBoundingBoxFrame.flick.test.tsx`, `flow.annotatePassCarouselNav.model.test.ts`. Thresholds need a device drive. Related: [pan from the dot](2026-12-21-annotate-pan-from-dot.md).

## 2026-12-23 — fix (open gaps after the PR #614 review)

**Purpose:** Finishing with only Not in Photo marks dropped them without asking, and the iOS edge swipe worked beside the photo only.
**Change:** `useAnnotatePass` asks "No box for this cat" before such a pass ends; staying keeps the marks. `EdgeBackSwipeBar` gives the top and bottom bars the same left-edge swipe, limited by the gesture's `hitSlop`. The gap at mid-height stays: the left resize handle needs it. Covered in `flow.leaveBoxAnnotation`. Not tried on an iPhone.
