# Code audit — re-review of PR #572 fixes (all lenses, P2s and new bugs)

Reviewed 2026-12-15 on `feat/camera-in-view-mode-strip` at `f90199f`. Scope: `git diff 8048fb2..f90199f` (28 files), read against the full PR diff and the Kotlin it depends on (`CameraSessionController.kt`, `CameraSessionListener.kt`, `ViewZoom.kt`, `NativeIdentificationCameraView.kt`, `NativeIdentificationCameraModule.kt`). Kotlin is outside the protocol's default scope; it was read to trace events and to look for compile errors (no SDK here; CI compiles).

`ran`: `npx jest src/features/camera-control src/features/settings` passes (20 suites, 147 tests). `npx tsc --noEmit` and `npx eslint` on `src/features/camera-control`, `src/features/settings` and `modules/native-identification-camera/src` print nothing. Everything else is `source` or `test-read`.

## Summary

- **No P1 and no P2 remain.** Every earlier P2 is fixed in code, and the new behaviour traces correctly end to end. Eight P3s remain, none blocking.
- Earlier P2s: LOGIC-1/NAV-1 (capture-in-flight guard), NAV-2 (Pan `success`), NAV-3 (zoomed swipe, Kotlin to JS), LOGIC-2 (bind-failure revert), MVVM-1 (swipe rule in `lib`), MVVM-T-1/LOGIC-T-1 (composition tests), NAV-T-1 (gesture tests), STYLE-T-1 (resolved-style tests): fixed. STYLE-1/NAV-4 (strip width): mitigated (padding, edge cues, centring) but the "fits 360dp" claim is probably untrue; see R-3, now P3 because overflow is signposted and the selected chip stays in view.
- Kotlin: no compile error found in `NativeIdentificationCameraView.kt` or `NativeIdentificationCameraModule.kt`. The zoom event path is correct, including `resetViewZoom` on unbind.
- Largest remaining risk: the strip is disabled whenever the camera is not ready (`useNativeCameraCapture.tsx:117`), so a bind failure that the revert cannot undo leaves the strip dead as well as the shutter (R-1).
- Tests: the new tests exercise real events and would fail on the obvious mutations. Gaps are small (R-T-1 to R-T-3).
- Counts: P3 x8, test findings x3.

## Verification of earlier P2s

| Earlier finding                   | Status             | Where it is fixed, and how I traced it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LOGIC-1 / NAV-1 capture in flight | Fixed              | `useNativeCameraCapture.tsx:115-118` passes `disabled: isTakingPhoto \|\| !isCameraReady`; `useCameraModes.ts:116` returns early on `disabled`; the strip gets `disabled` (`NativeCameraScreen.tsx:175`) and drops touches (`CameraModeStrip.tsx:101`). `isTakingPhoto` is set before the awaited capture and cleared in `finally` (`useCapturedPhotoWorkflow.ts:232-243`). The swipe goes through `step` to `select`, so it is gated by the same flag.                                                                                                                                                                                                                                                                    |
| NAV-2 Pan success                 | Fixed              | `NativeCameraScreen.tsx:92-97`: `onEnd((event, success) => { if (!success) return ... })`. The test drives `State.CANCELLED` through `fireGestureHandler` and asserts no step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| NAV-3 zoomed swipe                | Fixed              | Kotlin: `applyViewZoom` calls `listener.onViewZoomChanged(zoom)` on every pinch step (`CameraSessionController.kt:182-190`), and the view reports only a crossing of 1x (`NativeIdentificationCameraView.kt:67-71`). `unbindCamera` calls `resetViewZoom()` (`:784`), so a mode pick, flip or isActive change that rebinds emits `zoomed=false`. The `pinchZoom=false` setter also calls `resetViewZoom()` (`:289`). `ViewZoom.reset()` returns `minScale`, so `isZoomed` is false. JS: `handleCameraZoomChange` sets `isZoomed` from `nativeEvent.zoomed === true`; `stepNow` skips the swipe while zoomed; flip also clears it (`handleBeforeFlip`). A chip tap while zoomed still works and its rebind resets the zoom. |
| LOGIC-2 bind-failure revert       | Fixed              | `select` records `revertTo = { mode: chosen }`; `handleError` restores it once and clears it; `handleReady` and `resetReport` clear it. A failing revert finds nothing pending, so there is no loop. A Night bind that fails retries as low light in Kotlin (`:766-768`) and ends in ready or `onError`, so it is covered.                                                                                                                                                                                                                                                                                                                                                                                                 |
| STYLE-1 / NAV-4 strip width       | Mitigated, see R-3 |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| MVVM-T-1 / LOGIC-T-1              | Fixed              | `useNativeCameraCapture.modes.test.ts` runs the real `useNativeCameraCapture` and `useCameraModes` with only the workflow faked. It covers the ready-flag drop and restore, flip reset, late Night, in-flight guard, not-ready guard, zoom gate, revert and `photo_captured`.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| MVVM-1                            | Fixed              | `swipeStep` and `MODE_SWIPE_DISTANCE` are in `lib/cameraModes.ts` with boundary tests (63 vs 64).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| NAV-T-1                           | Fixed for the Pan  | `NativeCameraScreen.modeSwipe.test.tsx` drives the real gesture with `fireGestureHandler`. Tap and the `Native` composition are still untested (R-T-3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| STYLE-T-1                         | Fixed              | `CameraModeStrip.test.tsx` asserts resolved `backgroundColor`, `minHeight` and text colour against `UnistylesRuntime.getTheme()` tokens. It checks one theme only (the unistyles mock does not switch), and the test says so.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Findings

### R-1 — P3: The strip is dead for any bind failure that the revert does not cover

**Where:** `src/features/camera-control/hooks/useNativeCameraCapture.tsx:115-118`, `:219-230`; `src/features/camera-control/hooks/useCameraModes.ts:105-112` · **Basis:** source · **Confidence:** confirmed

```ts
useCameraModes({
  onModeChange: handleModeChange,
  disabled: isTakingPhoto || !isCameraReady,
})
```

**Evidence:** `handleCameraError` sets `isCameraReady` false. `handleError` reverts only when a pick is pending (`revertTo`). Any other `onCameraError` leaves `isCameraReady` false for good: the first bind failing (`listener.onError` at `CameraSessionController.kt:635`, `:400`, `:770`), the revert's own bind failing, or an error after a flip. The strip is then disabled (`pointerEvents none`, chips `disabled`) together with the shutter. Before this fix a chip tap would at least have tried another mode.

**Human path:** a test-drive build with `EXPO_PUBLIC_CAMERA_FIELD_CONDITION=night` (or `fine_detail`) on a device where that config cannot bind: open Camera, the bind fails, the preview is blank, the shutter is greyed, and Standard cannot be tapped. Recovery is flip, or background and foreground. In a release build the default is Standard and a pick failure is reverted, so it needs a camera-in-use or provider failure to reach.

**Fix:** keep `disabled` for `isTakingPhoto` only, and let a pick through when the camera is not ready because of an error (track a `hasBindError` flag set in `handleCameraError` and cleared by ready), or drop `!isCameraReady` from `disabled` and rely on the rebind being posted behind the pending one. Smallest: `disabled: isTakingPhoto || (!isCameraReady && !bindFailed)`.

### R-2 — P3: A ready event from the previous bind clears the pending revert

**Where:** `src/features/camera-control/hooks/useCameraModes.ts:73` · **Basis:** source · **Confidence:** plausible (narrow)

**Evidence:** `handleReady` sets `revertTo.current = null` for any ready event, not only the one for the pick's own bind. Kotlin rebinds on its own in one case: a Night request when the extensions manager settles late (`settleExtensions`, `CameraSessionController.kt:441-444`).

**Human path:** stored Night, the manager settles late, and a ready from that rebind is delivered just after the user picks Detail and the pick's bind then fails. The revert is gone, so the strip stays on a failed Detail with the strip disabled (R-1). Needs a pick within milliseconds of the late ready. Not worth code beyond R-1's fix.

### R-3 — P3: The chip row still overflows 360dp at 1.0x text, and the comment claiming otherwise is probably wrong

**Where:** `src/features/camera-control/screens/camera/index.styles.ts:99-111`, `src/shared/config/themes.ts:140` · **Basis:** source arithmetic, not measured · **Confidence:** plausible

**Evidence:** the label variant is 18sp bold (`typography.base`). The five labels hold 34 characters (Standard 8, Low light 9, Motion 6, Detail 6, Night 5). The row has 5 x (2 x 8dp padding + 2 x 1dp border) = 90dp of chrome, 4 x 4dp gaps, and 2 x 16dp gutter padding. At a typical 9 to 10dp per character for 18sp bold, text alone is 306 to 340dp, so the row is about 440 to 480dp wide with Night, and about 390 to 420dp wide without it (Standard, Low light, Motion, Detail). A 360dp phone shows 360dp, and a 412dp phone is still short with Night. The implementation note admits the width is not measured; the code comment `so the five labels fit a 360dp phone at 1.0x text` asserts it.

**Human path:** Pixel-class phone, strip with Night offered: the row scrolls, a 12dp dimmed band marks the hidden side, and the selected chip is centred. Usable, so P3. Night on the far right is off screen unless selected.

**Fix:** measure on a device or in a layout test; then either drop the label size for the chips, shorten "Standard", or correct the comment and doc to "scrolls on narrow phones". Also confirm the 12dp `overlay` band does not hide the last chip's label (it is drawn over the content with `pointerEvents none`).

### R-4 — P3: A tiny accidental pinch leaves the preview "zoomed" at about 1.0x and silently disables the swipe

**Where:** `CameraSessionController.kt:141`, `ViewZoom.kt:22`, `NativeIdentificationCameraView.kt:67-71`; `useNativeCameraCapture.tsx:150-156` · **Basis:** source · **Confidence:** plausible

**Evidence:** `isZoomed = scale > minScale`, so `1.02x` counts. The label shows `1.0×` and the swipe is blocked until the user pinches back to exactly 1x (the coerce makes that reachable) or taps a chip.

**Human path:** two-finger touch while framing, a small spread, release, then swipe for a mode: nothing happens and nothing says why.

**Fix:** small epsilon on the event (`zoom.scale > 1.05f`) or on `ViewZoom.isZoomed`; keep the label rule unchanged.

### R-5 — P3: Flip is not gated while a capture runs, so the new guard is inconsistent

**Where:** `src/features/camera-control/screens/camera/CameraChrome.tsx:236-238`, `useCapturedPhotoWorkflow.ts:265-268` · **Basis:** source · **Confidence:** confirmed (pre-existing; LOGIC-1 noted it)

**Evidence:** the flip button has no `disabled`, and `flipCamera` ignores `isTakingPhotoRef`. A flip changes the `position` prop and rebinds, which is the same failure LOGIC-1 fixed for picks.

**Fix:** `if (isTakingPhotoRef.current) return` in `flipCamera`, and `disabled` on the button.

### R-6 — P3: A persisted pick written by an interim build freezes the default

**Where:** `src/features/settings/hooks/useSettingsStore.ts:116-131` · **Basis:** source · **Confidence:** plausible (test-drive installs only)

**Evidence:** the merge is correct for the three cases that matter: absent stays absent (`{...DEFAULT_SETTINGS, ...persisted}` with no key), `null` survives as an explicit Standard (`pick !== null` short-circuits the validity check), and an unknown string is deleted. `undefined` through `normalizeSettings` is harmless (it spreads). But a test install that ran commit `8048fb2` or earlier saved the build default as a pick on its first settings write, and keeps winning over a changed build variable. Not an issue for users who never had that build; `builds.md` now says to clear data.

### R-7 — P3: Night is kept early only for a stored Night, so a flip with another mode hides it again until the ready event

**Where:** `src/features/camera-control/hooks/useCameraModes.ts:64-67`, `lib/cameraModes.ts:25-38` · **Basis:** source · **Confidence:** confirmed (by design)

`keepNight = chosen === 'night'`. Traced states: stored Night with `reported` null shows Night selected and in place; the first report without Night removes it and the highlight moves to what ran (one reflow, once); with Night in the report it stays. After a flip the report resets, so Night disappears from the strip for a few hundred ms if the chosen mode is not Night, then returns. That is the intended trade (no chip is added and then removed under the thumb). One side effect: if the user picks another mode, `keepNight` drops but the report already lists Night, so it stays. No bug; recorded because the task asked.

### R-8 — P3: `step` and the zoom gate read the latest closure after the render, not during it

**Where:** `src/features/camera-control/hooks/useNativeCameraCapture.tsx:125-141` · **Basis:** source · **Confidence:** confirmed, harmless

`latestStep.current = stepNow` runs in `useEffect`, so a gesture that ends between a render and its effect uses the previous closure. Effects flush before the next input event on RN, so the window is not reachable by a finger. `stepMode` has a fixed identity, so the preview gesture is no longer rebuilt on a ready event (LOGIC-6/NAV-8 fixed). The first-render value of the ref is the first `stepNow`, which is correct.

## Test findings

### R-T-1 — P3 coverage gap: revert recovers, but the test stops before the recovery

**Where:** `useNativeCameraCapture.modes.test.ts` ("goes back to the previous mode when the bind after a pick fails"), `useCameraModes.test.ts` · **Basis:** test-read

The test asserts `fieldCondition` is back to `null` and `isCameraReady` is false, then ends. A mutation that reverts the store but forgets `onModeChange` still passes at the composition level (the flag is already false from the error). Add `handleCameraReady` and assert `isCameraReady` true and `selected` Standard. R-1 (a non-pick error leaves the strip disabled) has no test either way; add one when R-1 is decided.

### R-T-2 — P3 coverage gap: zoom reset on flip

**Where:** `useNativeCameraCapture.modes.test.ts` · **Basis:** test-read

Deleting `setIsZoomed(false)` from `handleBeforeFlip` (`useNativeCameraCapture.tsx:73`) passes: no test flips after a zoom event. Add: zoom event true, `flipCamera`, `step(1)` changes the mode. The test that blocks the swipe while zoomed would catch a stale `latestStep` (it reads `cameraModes.step` after the update), but nothing holds `step` across a render the way the gesture does; mutation passing: make `stepMode` depend on `[stepNow]` (identity changes, behaviour unchanged).

### R-T-3 — P3 coverage gap: the screen test fakes the hook and covers the Pan only

**Where:** `NativeCameraScreen.modeSwipe.test.tsx` · **Basis:** test-read

The mocked `useNativeCameraCapture` returns a literal, so it is not typed against the real return type and would not fail if the hook renamed `cameraModes.step`. The Tap-to-focus and the `Gesture.Native()` simultaneity are not asserted. Both are narrow; a typed `jest.mocked` return or `ReturnType<typeof useNativeCameraCapture>` annotation on the fake would close the first. No never-fail tests found: the sign, 64dp threshold and cancelled-drag assertions each fail under the obvious mutation; `swipeStep` boundary tests pin 63/64.

## Handoffs

- `navigation-ui`: `CameraModeStrip.tsx:101` `pointerEvents` on `ScrollView` also stops manual scrolling of the strip while busy (every pick dims and locks it until the next ready). Acceptable; confirm on a device.
- `aesthetics-tokens`: R-3's 12dp `overlay` edge band over the end chip.
- `duplication`/docs: `docs/agents/ui-ux/current-state/camera-mode-strip.md` says the chips "come close to fitting a 360dp phone"; see R-3. The earlier `constants.ts` pointer to `builds.md` is now valid (`builds.md:147-151`).

## Kotlin compile check (read only)

- `NativeIdentificationCameraView.kt`: `ViewZoom` is a public class in the same core package; the `import` is correct. `onViewZoomChanged` is declared with a default body in `CameraSessionListener`, so `override fun onViewZoomChanged(zoom: ViewZoom)` is valid in the anonymous object. `reportedZoomed` and `onCameraZoomChange` are declared before `controller`, so both are initialised before the controller can call back. `mapOf("zoomed" to zoom.isZoomed)` is a `Map<String, Boolean>`, which `EventDispatcher.invoke` accepts the same way the existing `Map<String, List<String>>` call does. The early `return` in a block-bodied Unit function is fine.
- `NativeIdentificationCameraModule.kt`: `Events(...)` adds `"onCameraZoomChange"`, matching the property name. No other change.
- One runtime note, not a compile error: `onDetachedFromWindow` calls `controller.release()`, which calls `unbindCamera()` and then `resetViewZoom()`. If the view was zoomed, that dispatches `onCameraZoomChange` while detaching. The same applies to `session_unbound` and existing events, and the dispatch is guarded by `reportedZoomed`, so only a zoomed teardown does it. Check on a device that Expo drops it quietly.
- `modules/native-identification-camera/index.ts` exports `NativeCameraZoomChangeEvent`, which `types.ts` defines; `tsc` passes.

## Not reviewed

- Device behaviour: CameraX failing a capture on unbind, RNGH cancelling an active pan on a second pointer, real label widths (R-3), the late-Night rebind timing (R-2). No device or emulator here.
- Kotlin beyond the diff and the event path; iOS (the strip is hidden and `fieldCondition` is null there, covered by an existing test).
- Aesthetics lens P3s (STYLE-2, 3, 5) and duplication: outside this re-review's question; STYLE-4/NAV-7 (pressed feedback, haptic) are fixed in `CameraModeStrip.tsx:111-129` and `index.styles.ts`.

## Docs read

- `docs/agents/code-review-protocol.md`, `docs/agents/project_instructions.md` (index).
- `docs/reviews/2026-12-15-code-audit-{logic,mvvm,navigation-ui,aesthetics-tokens}-pr572.md` (findings list; the logic report in full).
- `docs/agents/ui-ux/current-state/camera-mode-strip.md` and `camera-pinch-zoom.md` (diff), `docs/agents/builds.md` (diff).
- `docs/agents/domain.md`, `docs/agents/testing.md` and `docs/PROJECT_STRUCTURE.md`: not reopened in full; the protocol's test-review list was applied.
