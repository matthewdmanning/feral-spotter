# Code audit — logic, PR #572 (camera mode strip, issue #570)

Reviewed 2026-12-15 on `feat/camera-in-view-mode-strip` at `8048fb2`. Scope: `git diff origin/main...HEAD` (JS/TS, docs), read against the Kotlin it depends on (`CameraSessionController.kt`, `BindPlan.kt`, `NativeIdentificationCameraView.kt`, `NativeIdentificationCameraModule.kt`, `types.ts`). Kotlin is outside the protocol's default scope; read only to trace events, not reviewed. `ran`: the three new Jest suites pass (`useCameraModes`, `cameraModes`, `CameraModeStrip`: 9 tests). Everything else is `source` or `test-read`.

## Summary

- No P1. Two P2: a mode change during an in-flight capture is not blocked (LOGIC-1), and a failed bind after a pick leaves the shutter dead with a no-op way to retry (LOGIC-2).
- Six P3: re-tapping the fallback highlight overwrites the stored Night choice (LOGIC-3), a cancelled pan still steps (LOGIC-4), persisted default and unvalidated persisted value (LOGIC-5), unstable `modes` identity rebuilds the gesture on every ready event (LOGIC-6), stale ready re-enabling the shutter (LOGIC-7), telemetry gaps (LOGIC-8).
- Traced, and fine: Kotlin emits `onCameraReady` after every successful `bindCamera` (initial, flip, prop change, settle rebind, Night retry), so the ready flag dropped by `onModeChange` recovers on success. It is not emitted on a failed non-Night bind (LOGIC-2). Unknown-to-known availability, flip reset, stored-but-unavailable Night, and the late `onCameraFieldConditions` path are correct as designed. Swipe stepping clamps correctly and never targets a hidden mode.
- Tests: the hook tests mock the one seam that matters (`onModeChange`), so the ready-flag drop, flip reset, swipe gesture and settings merge have no test that fails if they break (LOGIC-T-1 to T-3).
- Counts: P2 x2, P3 x6, test findings x4.

## Findings

### LOGIC-1 — P2: A mode pick or swipe during an in-flight capture rebinds the session under it

**Where:** `src/features/camera-control/screens/camera/NativeCameraScreen.tsx:169-174` (strip), `:80-91` (swipe), `hooks/useCameraModes.ts:77-87` · **Basis:** source · **Confidence:** plausible (JS side confirmed; the native failure is CameraX behaviour)

**Evidence:** `select` and `step` have no `isTakingPhoto` guard, and `CameraModeStrip` has no `disabled` prop. Only the shutter is gated: `disabled={!canCapture || isTakingPhoto || !isCameraReady}` (`NativeCameraScreen.tsx:179`). `select` ends in `onModeChange` and `updateSetting`, which changes the `fieldCondition` prop. The controller's setter raises `needsRebind` and `applyPendingConfiguration` posts `unbindCamera(); bindCamera()` (`CameraSessionController.kt:478-488`). A capture is a posted `takePicture` on `boundSession.imageCapture` (`:868-906`).

**Human path:** Android, Night selected (a multi-second capture), press the shutter, then swipe the preview or tap another chip within the capture. The session is unbound while `takePicture` runs. Expected: CameraX fails the capture (camera closed). `runCapture` catches it, reports `PHOTO_CAPTURE_FAILED`, and the photo is lost. Flip has the same hole (`flipCamera` is not gated either), but it was one button; a swipe anywhere on the preview makes it easy to hit.

**Fix:** pass `isTakingPhoto` into `useCameraModes` (or into `select`) and ignore picks while `isTakingPhotoRef.current` is true; render the strip with a `disabled` state. Reuse `isTakingPhotoRef` from `useCapturedPhotoWorkflow`.

### LOGIC-2 — P2: A failed bind after a pick leaves the shutter dead, and re-tapping the highlighted chip does nothing

**Where:** `hooks/useCameraModes.ts:79` · `hooks/useNativeCameraCapture.tsx:60` · `screens/camera/NativeCameraScreen.tsx:143` · `CameraSessionController.kt:752-778` · **Basis:** source · **Confidence:** confirmed

```ts
if (mode === stored) return
...
onModeChange: useCallback(() => setIsCameraReady(false), []),
```

**Evidence:** `onModeChange` drops the ready flag expecting a new ready event. In Kotlin, `listener.onReady` runs only after a successful `bindToLifecycle` (`:722-745`). A non-Night throw goes to `listener.onError(message)` with no ready event (`:775`); Night retries once as low light and succeeds or fails the same way. `onCameraError` only calls `setIsCameraReady(false)`. The strip then highlights the stored (failed) mode, so tapping it is a no-op (`mode === stored`). The previous session was already unbound (`unbindCamera()` runs before `bindCamera()` in the posted rebind).

**Human path:** Android device where a field config cannot bind (for example an unsupported raw or resolution combination for Detail). Tap Detail. Preview freezes or goes blank, shutter greyed forever. The user must tap a different chip, or flip, to recover, and nothing says why. Before this PR the variable was build-time, so a bad condition could not be picked mid-session.

**Fix:** on `onCameraError`, if a mode change is pending (remember the previous mode in a ref when `select` runs), revert the store to that mode (or Standard) so the next rebind restores a working session, and keep `reportError`. Smaller alternative: let a tap on the stored mode re-raise a rebind when the ready flag is false.

### LOGIC-3 — P3: Tapping the chip that shows the fallback overwrites the stored Night choice and rebinds for nothing

**Where:** `hooks/useCameraModes.ts:77-87`, `lib/cameraModes.ts:41-47` · **Basis:** source · **Confidence:** confirmed

**Evidence:** `shownMode` returns `ran` when the stored mode is not offered, but `select` compares against `stored`, not `selected`. The design note says "the stored choice is kept and applies again where it can run" (`camera-mode-strip.md:34`).

**Human path:** Stored Night; this lens has no Night extension, so the strip highlights Low light. Tap Low light (the highlighted chip, a natural "confirm" tap): `stored` is `night`, so `select('low_light')` proceeds. It writes `low_light` to the store (Night is lost on this install, including the other lens where Night works), rebinds the camera for no change, drops the ready flag, and sends `camera_mode_selected` with `previous=low_light, selected=low_light`.

**Fix:** in `select`, `if (mode === selected) return` and compare `selected` rather than `stored` for the no-op test. Then a re-tap neither rebinds nor loses Night. (This also gives LOGIC-2 a different shape; handle both together.)

### LOGIC-4 — P3: A cancelled pan still steps the mode

**Where:** `screens/camera/NativeCameraScreen.tsx:87-90` · **Basis:** source (RNGH 3.3 `onEnd(event, success)` signature checked in `node_modules`) · **Confidence:** plausible

```ts
.onEnd((event) => {
  if (Math.abs(event.translationX) < MODE_SWIPE_DISTANCE) return
  stepMode(event.translationX < 0 ? 1 : -1)
```

**Evidence:** `onEnd` runs when an active pan ends, with `success=false` if it was cancelled. `maxPointers(1)` cancels an active pan when a second finger lands (expected RNGH Android behaviour; not run). The handler ignores `success`.

**Human path:** drag one finger 70dp sideways while framing, then add a second finger to pinch. The pan is cancelled, `onEnd` fires with the large `translationX`, and the mode changes mid-pinch (and the session rebinds, the zoom resets).

**Fix:** `.onEnd((event, success) => { if (!success || ...) return ... })`.

### LOGIC-5 — P3: The build variable default is frozen into storage by any settings write, and a persisted value is not validated

**Where:** `src/features/settings/hooks/useSettingsStore.ts:77`, `:118-129` · **Basis:** source · **Confidence:** confirmed (the freeze), plausible (the bad value)

**Evidence:** `persist` writes the whole `settings` object on any `set`. So the first time the user changes any setting (for example `keep_photos_on_device`), the build default for `camera_field_condition` is saved as if it were the user's pick. The merge `{ ...DEFAULT_SETTINGS, ...persistedSettings }` then lets it beat any later `EXPO_PUBLIC_CAMERA_FIELD_CONDITION`. A test driver who rebuilds with a new variable on an installed build gets the old value silently; `constants.ts` still describes the variable as the test-drive selector. The same pattern already exists for `camera_performance_checks`, so this is consistent but newly user-visible.

A persisted string that is not a `NativeFieldCondition` (a renamed condition in a later build) passes through the merge. Native treats it as Standard (`FieldCondition.fromProp`), while JS `stored` holds garbage: `shownMode` shows Standard and `select` of any real mode works, but `fieldCondition` telemetry on `photo_captured` reports the garbage string.

**Fix:** validate `camera_field_condition` in `merge` (reuse `asFieldCondition`, export it from `constants.ts`); keep the default out of storage until the user picks (or document that testers must clear data). `constants.ts` says the variable is "described in docs/agents/builds.md", but that file does not mention it (see Handoffs).

### LOGIC-6 — P3: Every ready event hands `modes` a new array, which rebuilds the swipe gesture and re-centres the strip

**Where:** `hooks/useCameraModes.ts:53` and `:43`, `screens/camera/NativeCameraScreen.tsx:102`, `CameraModeStrip.tsx:50` · **Basis:** source · **Confidence:** confirmed

**Evidence:** `reported: payload?.availableFieldConditions ?? current.reported` takes the event's fresh array each time, so `useMemo(() => offeredModes(...), [report.reported])` returns a new `modes`, `step` changes, and `previewGesture` (deps `[focus, previewSize, stepMode]`) is rebuilt. The strip's `useEffect(centreSelected, [centreSelected, modes])` also re-runs and scrolls. A ready event can arrive while the user is dragging (the late Night rebind). The gesture is replaced mid-drag, which may drop that swipe. Low impact.

**Fix:** keep the old array when the contents match (compare in `setReport`), and read `selected`/`modes` through a ref in `step` so the gesture does not depend on them.

### LOGIC-7 — P3: A ready event from the previous bind can re-enable the shutter early; native-initiated rebinds do not drop the flag

**Where:** `hooks/useNativeCameraCapture.tsx:60`, `:129-131` · **Basis:** source · **Confidence:** plausible, narrow window

**Evidence:** `setIsCameraReady(true)` runs for any ready event. A ready emitted just before the pick but delivered after `onModeChange` makes the shutter live until the next bind's ready. Likewise a native rebind that JS did not start (the late Night manager rebind, `settleExtensions` at `CameraSessionController.kt:441-444`) never drops the flag. Natively the window is harmless: `capture` is posted behind the rebind post and bind is synchronous (`:875`). The cost is a flash of enabled shutter during the rebind. Judged by real timing (a few ms to a rebind), not worth code beyond what LOGIC-1 adds. Reported so the "ready flag dropped on mode change" invariant is understood as best effort.

### LOGIC-8 — P3: Telemetry gaps

**Where:** `hooks/useCameraModes.ts:77-87`, `analytics.ts` (event comment) · **Basis:** source · **Confidence:** confirmed

- The event comment says "(tap or swipe)" but the payload cannot tell them apart. Add `source: 'tap' | 'swipe'` if swipe adoption matters for the field test.
- Event fires before the rebind is known to have succeeded (LOGIC-2), so a bad mode counts as a selection with no outcome. `camera_device_ready` has `field_condition` (what ran) only under `camera_performance_checks`.
- `field_condition_previous` is `selected` (what the strip showed), not `stored`, so the Night-fallback pair in LOGIC-3 reports a no-op change.
- `photo_captured.field_condition_selected` is the stored choice, as documented. Correct, and the capture closure carries it (`fieldCondition` is in the deps at `:262`).

## Test findings

### LOGIC-T-1 — Misses regressions: the ready-flag drop and flip reset are untested

**Where:** `hooks/__tests__/useCameraModes.test.ts` (whole file), `useNativeCameraCapture.ready.test.ts` · **Basis:** test-read

`useCameraModes.test.ts` passes `onModeChange` as `jest.fn()`, so the one line that matters, `onModeChange: useCallback(() => setIsCameraReady(false), [])` in `useNativeCameraCapture.tsx:60`, is never run. Mutations that pass: delete that `setIsCameraReady(false)`; delete `resetModesReport()` at `:73`; stop passing `handleModesReady` from `handleCameraReady` (`:132`). `resetReport` is not called by any test. Add a test on `useNativeCameraCapture`: pick a mode, assert `isCameraReady` false, call `handleCameraReady`, assert true; call `flipCamera` and assert Night is offered again and `isCameraReady` is false. Add the failure path from LOGIC-2 when fixed.

### LOGIC-T-2 — Coverage gap: the swipe gesture has no test

**Where:** `NativeCameraScreen.tsx:80-91` · **Basis:** test-read

Direction (`< 0` is next), `MODE_SWIPE_DISTANCE`, the `activeOffsetX`/`failOffsetY` bounds and the `success` flag (LOGIC-4) are unexercised. Mutations that pass: invert the sign; set the distance to 0; drop `maxPointers(1)`. RNGH ships Jest helpers (`fireGestureHandler`/`getByGestureTestId`); a model test on the screen with a mocked native view can drive left and right swipes and a short drag. A threshold of 64dp and sign are the high-value assertions.

### LOGIC-T-3 — Coverage gap: settings default and merge

**Where:** `src/features/settings/hooks/__tests__/useSettingsStore.persistence.test.ts` (no case added) · **Basis:** test-read

Nothing asserts that a persisted `null` overrides the build default (the design's "Standard wins"), that a missing key takes the default, or that a junk value is rejected. The env variable is read at module load, so use `jest.isolateModules` with `process.env.EXPO_PUBLIC_CAMERA_FIELD_CONDITION` set, the way `loadRehydrated` already isolates the store. Mutation that passes today: spread order swapped in `merge`, so the build variable wins over a stored Standard.

### LOGIC-T-4 — Test shape: the stored-unavailable path is asserted once, and it misses the re-tap

**Where:** `useCameraModes.test.ts:19-52`, `lib/__tests__/cameraModes.test.ts:27-32` · **Basis:** test-read

The first hook test is good: it follows a real event sequence (ready without Night, then the late event) and checks the store keeps Night. It never presses the highlighted fallback chip (LOGIC-3), and the step test starts from Standard only. After the LOGIC-3 fix add: stored Night, ready without Night, `select('low_light')` leaves the store at `night` and calls `onModeChange` zero times. No never-fail tests found; `CameraModeStrip.test.tsx` renders real props and presses a real chip. Stores are reset between tests by `__mocks__/zustand.ts`, so no leakage.

## Handoffs

- `duplication`/docs: `src/shared/config/constants.ts:70` says the variable is "described in docs/agents/builds.md", but `docs/agents/builds.md` has no mention of `EXPO_PUBLIC_CAMERA_FIELD_CONDITION`. Add it or fix the pointer.
- `navigation-ui`: `CameraModeStrip.tsx:50` re-centres on every `modes` identity change (see LOGIC-6); chips have no disabled state for LOGIC-1.
- `mvvm`: `NativeCameraScreen.tsx` now owns swipe policy (`MODE_SWIPE_DISTANCE`, direction mapping); it could live in a hook next to `useCameraModes`.

## Not reviewed

- Kotlin correctness, layout, enlarged text, theme tokens, copy: other lenses or out of scope.
- Device behaviour (CameraX failing an in-flight capture on unbind, RNGH cancelling an active pan on a second pointer): from source and library reading only; no device or emulator here. The implementation note already lists the device pass as unverified.
- iOS: the strip is hidden and `fieldCondition` is null (`useCameraModes.ts:36,103`); covered by one test.

## Docs read

- `docs/agents/code-review-protocol.md`, `docs/agents/domain.md` (Language section), `docs/agents/project_instructions.md` (index).
- `docs/implementations/2026-12-15-camera-mode-strip.md` and `docs/agents/ui-ux/current-state/camera-mode-strip.md`.
- `docs/reviews/2026-12-15-code-audit-logic-pr571-rereview.md` (Kotlin availability and bind behaviour; its R-2 explains why the first ready event under-reports Night, which this PR handles with the late event).
- `docs/adr/` listing checked; no ADR covers camera field conditions beyond `0010-shared-android-camera-core.md` (not in conflict).
- `docs/agents/testing.md` and `docs/PROJECT_STRUCTURE.md` required reading: not opened in full; the checks above use the protocol's test-review list.
