# Code audit — navigation-ui (PR #572)

Reviewed 2026-12-15 on `feat/camera-in-view-mode-strip` at `8048fb2`. Scope: `git diff origin/main...HEAD` (issue #570), UI behaviour only: `CameraModeStrip.tsx`, the strip and Pan gesture in `NativeCameraScreen.tsx`, `index.styles.ts`, `useCameraModes.ts` as consumed by the screen, and the component, hook and lib tests. No new route, param or dialog is added, so the Expo Router checks found nothing to report.

## Summary

- 0 P1, 4 P2, 5 P3, plus 3 test findings. No finding is a crash; the P2s are user-visible behaviour in the field flow.
- Top risk: the mode strip stays live while a photo is being taken. A chip tap or a swipe rebinds the Android session mid-capture (NAV-1). The Legacy screen already blocks its mode control during a capture; this one does not.
- The one-finger Pan composes with pinch, tap-to-focus and the shutter as the note says. It has two gaps. It ignores the `success` flag, so a cancelled drag still changes mode (NAV-2). A drag on a zoomed preview changes mode and drops the zoom (NAV-3).
- By arithmetic the five chips are about 530dp wide at default text scale, so the strip scrolls on every phone width and Night starts off screen (NAV-4). The note claims this is only a problem for enlarged text.
- No test drives the Pan, the strip's placement in the screen, or scroll-to-selected (NAV-T-1, NAV-T-2).
- Jest run on the touched camera suites: 4 suites, 13 tests, all pass (`ran`). That says nothing about the gaps above.

## Findings

### NAV-1 — P2: the strip and the swipe stay live during a capture, and a mode change rebinds the session under it

**Where:** `src/features/camera-control/screens/camera/NativeCameraScreen.tsx:168-174` (strip), `:82-90` (Pan), `src/features/camera-control/hooks/useCameraModes.ts:77-90` · **Basis:** source · **Confidence:** plausible (the Kotlin guard is confirmed absent; whether CameraX fails the in-flight still was not run)
**Evidence:**

```tsx
{
  cameraModes.supported && (
    <CameraModeStrip
      modes={cameraModes.modes}
      selected={cameraModes.selected}
      onSelect={cameraModes.select}
    />
  )
}
```

The strip takes no `disabled` or `isTakingPhoto` prop. `select` always calls `updateSetting` and `onModeChange`. The native `fieldCondition` setter sets `needsRebind = true`, and `applyPendingConfiguration` then runs `unbindCamera(); bindCamera()` (`CameraSessionController.kt:475-488`). Nothing there checks for a capture in flight. `LegacyCameraScreen.tsx:123` wraps its capture-mode control in `pointerEvents={isTakingPhoto ? 'none' : 'auto'}` for the same reason.
**Human path:** Android, camera open, Low light or Night selected. Tap the shutter. Capture takes up to a few seconds in those modes. Before it returns, tap another chip or swipe the preview. The session unbinds under the pending `camera.capture`, so the photo can be lost or reported as a capture failure. The cat may be gone by the retry.
**Fix:** pass `isTakingPhoto` into `CameraModeStrip` and block taps while it is true, as `LegacyCameraScreen.tsx:123` does. Have the Pan `onEnd` return early when `isTakingPhoto`, or move that check into `useCameraModes.select`. Also disable the chips while `!isCameraReady`, so a second pick cannot interrupt a bind that is still settling.

### NAV-2 — P2: the Pan ignores `success`, so a cancelled drag still changes mode

**Where:** `NativeCameraScreen.tsx:87-90` · **Basis:** source (RNGH 3.3.0 `eventReceiver.ts`, `PanGestureHandler.kt`) · **Confidence:** confirmed
**Evidence:**

```tsx
.onEnd((event) => {
  if (Math.abs(event.translationX) < MODE_SWIPE_DISTANCE) return
  stepMode(event.translationX < 0 ? 1 : -1)
})
```

RNGH calls `onEnd(event, false)` when an ACTIVE Pan is cancelled or failed (`eventReceiver.ts:70-74`). On Android a second finger landing while the Pan is active triggers `cancel()` because `maxPointers(1)` is exceeded (`PanGestureHandler.kt:217-224`). A system touch cancel also does this. The callback never reads `success`, so any cancelled drag that passed 64dp commits.
**Human path:** one finger drags sideways past 16dp (the Pan is now active), then a second finger lands to start a pinch. If the first finger had already passed 64dp, the mode changes. The session rebinds, the shutter is disabled, and the view zoom resets to 1x as the pinch starts.
**Fix:** take the second argument and commit only on success: `.onEnd((event, success) => { if (!success || Math.abs(event.translationX) < MODE_SWIPE_DISTANCE) return; ... })`.

### NAV-3 — P2: a one-finger drag on a zoomed preview changes mode and silently drops the zoom

**Where:** `NativeCameraScreen.tsx:82-90`; `CameraSessionController.kt:776-785` · **Basis:** source · **Confidence:** confirmed for the mechanism. Not seen on a device.
**Evidence:** the Pan has no zoom state, so it fires at any zoom. The note lists this as a known gap. The cost is larger than the note says. A mode change rebinds, `unbindCamera()` calls `resetViewZoom()`, and the shutter then waits for the next ready event. The pinch-zoom record says "One finger pans when zoomed", so a user at 3-5x has reason to drag, yet the native view has no pan: it only runs a `ScaleGestureDetector`. The drag therefore does nothing except change the mode.
**Human path:** Android, pinch to 4x on a cat 15m away, then drag sideways. After 64dp the mode changes, the zoom jumps to 1x and the shutter dims until the camera is ready again. The user loses framing and the shot.
**Fix:** restrict the swipe to the unzoomed preview. The cheapest option is a native zoom-state event (the follow-up the note names). Until then, ignore the swipe after any pinch within the current session, or drop the preview swipe and keep chip taps. Correct `camera-pinch-zoom.md` if it claims a one-finger pan the native view does not implement.

### NAV-4 — P2: the five chips overflow the screen at default text scale, so Night starts off screen

**Where:** `src/features/camera-control/screens/camera/index.styles.ts:91-115`; `CameraModeStrip.tsx:60-100` · **Basis:** source plus arithmetic, no device · **Confidence:** plausible
**Evidence:** each chip is label text plus `paddingHorizontal: theme.spacing.lg` (16) on each side. The label variant is 18sp bold. Estimated label widths (Standard, Low light, Motion, Detail, Night) sum to about 310dp, plus 160dp chip padding, 32dp gaps and 32dp gutters, so about 530dp. A 360-412dp phone is 120-170dp short. The comment at `CameraModeStrip.tsx:29-30` and the note describe scrolling as the answer to enlarged text only. At 2.0x the row is roughly twice that.
**Human path:** open the camera on a 360dp Android phone with Standard stored. The first three chips and part of Detail show. Night, the mode added for #569, is hidden until the user scrolls the strip. Nothing but the clipped edge hints that it scrolls.
**Fix:** measure on a device or a narrow emulator first (the note marks layout UNVERIFIED). If it overflows, reduce the chip's horizontal padding to `spacing.md` or `sm`. Standards say do not shrink font sizes. If it still overflows, keep scrolling and give the edge a visible cue, such as a partly cut chip or an edge fade, and centre the selected chip on first layout without animation.

### NAV-5 — P3: the strip re-centres with an animated scroll on every ready event, which can fight a manual scroll

**Where:** `CameraModeStrip.tsx:50`, `useCameraModes.ts:44-60` · **Basis:** source · **Confidence:** plausible
**Evidence:** `useEffect(centreSelected, [centreSelected, modes])`. `handleReady` stores `payload.availableFieldConditions`, which is a new array each event, so `modes` is a new array each event even when the contents match. Every ready event, including the one after each pick and each flip, runs an animated `scrollTo`.
**Human path:** at enlarged text the user scrolls the strip to look at Night. A late `onCameraFieldConditions` or ready event arrives and the strip animates back to the selected chip mid-drag.
**Fix:** keep the previous `reported` array when the contents are equal, or key the effect on `selected` and the joined mode names. Scroll without animation on first layout.

### NAV-6 — P3: Night appears and disappears under the thumb while availability is unknown

**Where:** `src/features/camera-control/lib/cameraModes.ts:30-36`, `useCameraModes.ts:44` · **Basis:** source · **Confidence:** plausible
**Evidence:** `offeredModes(null)` offers all five. After the first ready event, a device without Night loses that chip. Because the row uses `justifyContent: 'center'` and the selected chip is re-centred, every chip moves. A camera flip calls `resetReport`, which restores the full list until the next ready event.
**Human path:** open the camera on a device without Night, or flip lenses. Within the first second a tap on the right-hand chips can land on a different chip once the row reflows.
**Fix:** the design choice is documented. Reduce the cost by disabling chip taps until the first ready event, or by keeping Night out of the first layout and adding it when reported. Do not hide it for good.

### NAV-7 — P3: chips give no pressed or haptic feedback and bypass the shared segmented control

**Where:** `CameraModeStrip.tsx:75-92` · **Basis:** source · **Confidence:** confirmed
**Evidence:** the chip is a raw `Pressable` with a static style and no `pressed` state or `selectionHaptic`. `SegmentedRow` (`src/shared/ui/atoms/SegmentedControl.tsx:70-83`) provides both. Reuse is a fair question, since `SegmentedRow` wraps rather than scrolls, but the chip should match its feedback. Other camera chips in `CameraChrome.tsx` are also raw, so this is consistent with the screen.
**Human path:** tap a chip. While the camera rebinds nothing moves for a moment, and the user has no feedback that the tap registered.
**Fix:** add `pressed` styling and `onPressIn={selectionHaptic}`. Consider giving `SegmentedRow` a scrolling variant instead of a second chip control (duplication lens).

### NAV-8 — P3: the preview gesture is rebuilt whenever the swipe handler changes

**Where:** `NativeCameraScreen.tsx:78-103` · **Basis:** source · **Confidence:** plausible
**Evidence:** `stepMode` depends on `modes`, `select` and `selected`, so the `useMemo` rebuilds the whole `Gesture.Simultaneous` on every mode change and every ready event, because `modes` changes identity (NAV-5). `previewSize` already did this, but rarely. A rebuild while a finger is down gives RNGH a new gesture config mid-touch.
**Human path:** hold a finger on the preview while a ready event arrives. The tap or swipe may be dropped. Not reproduced.
**Fix:** read `step` through a ref so the gesture only rebuilds on `focus` and `previewSize`.

### NAV-9 — P3: batched minor items

- `CameraModeStrip.tsx:60-100`: no swipe-on-strip handling. Swiping the strip scrolls it when it overflows and does nothing when it fits, while a swipe on the preview changes mode. Two meanings for the same motion in neighbouring regions.
- `NativeCameraScreen.tsx:161-182`: the full-width `bottomBar` swallows swipes and focus taps in the gaps around the controls. This is existing behaviour for tap, now also for swipe. Mention it in the next device pass.
- `index.styles.ts:99-107`: `modeChip` has `minWidth`/`minHeight` 48, which is correct. The `radiogroup` role is on a `ScrollView`. Screen readers are out of scope, so the role only matters for tests.

## Test findings

### NAV-T-1 — P2: coverage gap, nothing exercises the Pan, tap and pinch composition or the strip's placement

**Where:** no test for `NativeCameraScreen` beyond `CameraScreen.permissionGate.model.test.tsx` (gate only). Missing: swipe commits, short swipe does nothing, cancelled drag does not commit, tap-to-focus still fires, strip hidden on iOS · **Basis:** test-read · **Confidence:** confirmed
**Mutation missed:** setting `MODE_SWIPE_DISTANCE` to 0, flipping the swipe direction, dropping `maxPointers(1)`, ignoring `success` (NAV-2) or removing `{cameraModes.supported && ...}` all pass the 13 tests. RNGH ships `fireGestureHandler` and `getByGestureTestId` in `react-native-gesture-handler/jest-utils` for this.
**Fix:** one `flow.`-style screen test with a plain-language block. Render `NativeCameraScreen` with the native view mocked at the module boundary and a real settings store. Drive a left swipe through `fireGestureHandler`, then assert the Low light chip is checked and the shutter is disabled until the ready event. Add a cancelled-drag case that asserts no change.

### NAV-T-2 — P3: the strip test never fails on scroll-to-selected, the radio group or enlarged text

**Where:** `src/features/camera-control/screens/camera/__tests__/CameraModeStrip.test.tsx:9-26` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** the single test covers hidden modes, checked state and one tap. It does not check `scrollTo`, the group role or label, or layout under a font scale.
**Mutation missed:** a sign error in `chip.x + chip.width / 2 - stripWidth.current / 2`, or deleting the `scrollTo` call or the effect at `CameraModeStrip.tsx:50`, would pass. Layout at 2.0x cannot be asserted in Jest, so keep it as a device item, not a test.
**Fix:** spy on the `ScrollView` ref's `scrollTo`, fire `onLayout` on the strip and the selected chip, and assert the x offset. One extra assertion on the `radiogroup` name is enough.

### NAV-T-3 — P3: coverage gap, no test that a mode change drops the ready flag and a flip clears the report

**Where:** `src/features/camera-control/hooks/useNativeCameraCapture.tsx:58-75` and the unchanged `__tests__/useNativeCameraCapture.ready.test.ts` · **Basis:** test-read · **Confidence:** confirmed
**Mutation missed:** removing `onModeChange: ...setIsCameraReady(false)` or the `resetModesReport()` in `handleBeforeFlip` still passes. `useCameraModes.test.ts` only checks that a `jest.fn` `onModeChange` is called. The user-facing result is the shutter being usable while the session is still rebinding.
**Fix:** extend the ready test: after `ready`, `select('night')` makes `isCameraReady` false, and the next `handleCameraReady` makes it true again.

## Handoffs

- `logic`: `useCameraModes.ts:77-90`: a rapid second `step`/`select` reads `selected` and `stored` from the last render; check double swipes before the store re-renders. Also check that `useSettingsStore` `merge` keeps a persisted `null` over the build-variable default, as the note claims.
- `duplication`: `CameraModeStrip.tsx` is a second chip-radio control beside `SegmentedRow` and `ProfilePicPicker`.
- `aesthetics-tokens`: `index.styles.ts:99-115` uses `theme.colors.accent`/`accentText` on the camera screen. Check contrast over the live preview in both themes. `cameraCopy.modeOption` ("{mode} mode") is also a copy question.

## Not reviewed

- Kotlin, Swift and `modules/` internals beyond reading the field-condition setter, rebind and zoom-reset code to confirm NAV-1, NAV-2 and NAV-3.
- Device behaviour: chip widths, 2.0x text, swipe feel and pinch/swipe separation (the note marks all UNVERIFIED), both themes.
- Screen readers and TTS (out of scope per ui-ux-standards.md). Web.
- Route tree, params, deep links and dialogs: unchanged by this PR.
- Full test suite: only the four touched camera suites were run.

## Docs read

Read in full or in the relevant sections:

- `docs/agents/code-review-protocol.md`.
- `docs/agents/ui-ux-standards.md` (Placement, Padding, Font scaling, Human reachability, Supported platforms).
- `docs/agents/testing.md` (through "Writing interactions and assertions").
- `docs/agents/domain.md`: only a grep of the Camera terms (Camera screen, capture backend, Camera core), not the whole Language section.
- `docs/agents/ui-ux/current-state/camera-mode-strip.md` and `camera-pinch-zoom.md`.
- `docs/implementations/2026-12-15-camera-mode-strip.md`.
- `docs/adr/0010-shared-android-camera-core.md`: first 30 lines. No conflict found.

Not read, so the checks they would drive were not done:

- `docs/PROJECT_STRUCTURE.md` (no file-placement review was done).
- `docs/references/mobile-ux-layout-best-practices.md`.
- The prior audit `docs/reviews/2026-11-24-code-audit-navigation-ui.md` and its fix note `docs/implementations/2026-11-24-fix-audit-navigation-ui.md`. A prior finding may repeat here.
