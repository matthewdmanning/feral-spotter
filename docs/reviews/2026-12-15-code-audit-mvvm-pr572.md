# Code audit — MVVM alignment (PR #572, camera mode strip)

Reviewed 2026-12-15 on `feat/camera-in-view-mode-strip` at `8048fb2`. Scope: `git diff origin/main...HEAD` (issue #570): `src/features/camera-control/{lib/cameraModes.ts,hooks/useCameraModes.ts,hooks/useNativeCameraCapture.tsx,screens/camera/CameraModeStrip.tsx,screens/camera/NativeCameraScreen.tsx}`, `src/features/settings/hooks/useSettingsStore.ts`, `src/shared/{analytics/analytics.ts,config/constants.ts,config/text.ts}`, and the three new test files.

Ran: `npx eslint src/features/camera-control src/features/settings/hooks/useSettingsStore.ts` (no output, so the boundary, cycle and `../` rules pass) and `npx jest src/features/camera-control src/features/settings` (18 suites, 120 tests, all pass).

## Summary

- No P1. 1 P2 and 3 P3 source findings; 1 P2 and 2 P3 test findings.
- The layer split is mostly right. `lib/cameraModes.ts` holds pure rules, `useCameraModes` holds state, store writes and analytics, and `CameraModeStrip` takes only props. Dependency direction is clean: camera-control (7) imports settings (4) and shared (0) only, with no `../`, barrels or cycles. The settings store gains only a type import from `modules/` and a `shared/config` constant.
- The main defect is a repeat of prior MVVM-10/MVVM-T-3. The swipe decision (distance threshold and left means next) sits in `NativeCameraScreen`, where no test reaches it. Move it into `lib/cameraModes.ts`.
- The ViewModel composition is the main test gap. The new wiring (mode change drops the ready flag, flip clears the report, ready feeds the strip, `field_condition_selected` on `photo_captured`) has no test. Dropping `setIsCameraReady(false)` would let the shutter fire mid-rebind with every suite green.
- The new tests are well layered: the pure rules are tested without rendering, the hook test uses the real settings store, and the strip test only checks wiring. Only the analytics boundary is mocked.

## Findings

### MVVM-1 — P2: The swipe-to-mode rule lives in the View and no test reaches it

**Where:** `src/features/camera-control/screens/camera/NativeCameraScreen.tsx:21,88-89` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```ts
if (Math.abs(event.translationX) < MODE_SWIPE_DISTANCE) return
stepMode(event.translationX < 0 ? 1 : -1)
```

The screen decides whether a drag counts (the 64 dp constant) and which direction means "next mode". That is a rule about the mode strip, so it belongs with `neighbourMode` in the Model. The screen should only forward gesture numbers. This is the same shape as prior MVVM-10 (tap-to-focus maths in the View), which is still unfixed. This PR adds a second rule beside it.
**Human path / failure scenario:** the user opens the camera on Android and drags one finger left across the preview. A flipped sign or a changed threshold either reverses the swipe or makes a small drag change mode. No Jest test can catch it, and the implementation note lists no device pass.
**Fix:** add `swipeStep(translationX: number): 1 | -1 | null` and the distance constant to `lib/cameraModes.ts`, or have `useCameraModes` return `onSwipe(translationX)`. Then add a plain case test beside `cameraModes.test.ts`. The screen keeps only the `Gesture.Pan()` configuration.

### MVVM-2 — P3: The mode ViewModel lifecycle is wired from three places and exposed as a partial object

**Where:** `src/features/camera-control/hooks/useNativeCameraCapture.tsx:53-60,73,132,318`, `src/features/camera-control/screens/camera/NativeCameraScreen.tsx:141` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```ts
const { fieldCondition, handleReady: handleModesReady,
  resetReport: resetModesReport, ...cameraModes } = useCameraModes({
  onModeChange: useCallback(() => setIsCameraReady(false), []),
```

`useCameraModes` only works if its caller remembers three hooks-ups. `handleReady` goes through `handleCameraReady` and `resetReport` through `handleBeforeFlip`, both inside the capture hook. `handleFieldConditions` is wired by the View as `onCameraFieldConditions={cameraModes.handleFieldConditions}`. Every other native event handler comes from `useNativeCameraCapture` (`handleCameraReady`, `handleCameraDiagnostic`). The rest-destructure also gives the screen a `cameraModes` object that silently lacks `fieldCondition`, `handleReady` and `resetReport`. A missed hook-up compiles and only shows as a stale strip.
**Fix:** return `handleFieldConditions` from `useNativeCameraCapture` next to `handleCameraReady`, and expose only `{ supported, modes, selected, select, step }` to the screen. Build the `onModeChange` callback before the call, not inline in the argument.

### MVVM-3 — P3: The build-variable default is stored as if the user chose it

**Where:** `src/features/settings/hooks/useSettingsStore.ts:77,124-130` (the `merge`), `src/shared/config/constants.ts:66-76` · **Basis:** source · **Confidence:** plausible
**Evidence:** `camera_field_condition: CAMERA_FIELD_CONDITION` sits in `DEFAULT_SETTINGS`. zustand `persist` writes the whole `settings` object on any `set`. The first write of any other setting (for example a Settings toggle) therefore saves the env-derived value. The note and the doc comment say "a stored choice wins", and the merge then lets that saved value beat a later build's `EXPO_PUBLIC_CAMERA_FIELD_CONDITION`.
**Human path / failure scenario:** a tester installs a build with `EXPO_PUBLIC_CAMERA_FIELD_CONDITION=night`, flips any setting, then installs a build with `low_light` over it. The camera still opens in Night, although they never touched the strip.
**Fix:** keep "chosen" separate from "default". Either store `undefined` until the user picks (and resolve `stored ?? CAMERA_FIELD_CONDITION` in `useCameraModes`), or leave it as a known test-harness limit and say so in the note. The `logic` lens may rank it differently.

### MVVM-4 — P3: A presentational component sits in `screens/` next to the route

**Where:** `src/features/camera-control/screens/camera/CameraModeStrip.tsx` · **Basis:** source · **Confidence:** confirmed
The strip is a prop-only component that no other unit imports. `PROJECT_STRUCTURE.md` puts reusable components in `components/`, and `camera-control/components/` already exists (`CameraThumb`). It follows the precedent of `CameraChrome.tsx` in the same folder, so this is low priority. Its `useEffect` that centres the selected chip is a legitimate imperative scroll sync, not derived state. No finding there.
**Fix:** none needed now. Move it with `CameraChrome` if that folder is ever split.

## Test findings

### MVVM-T-1 — P2: Nothing tests the composed behaviour that keeps the shutter safe and the strip correct

**Where:** `src/features/camera-control/hooks/__tests__/useNativeCameraCapture.ready.test.ts` (the natural home; no mode case); subject `useNativeCameraCapture.tsx:60,73,132,217` · **Basis:** test-read · **Confidence:** confirmed
**Coverage gap:** `useCameraModes.test.ts` calls `onModeChange` as a bare `jest.fn()`, so it never checks that picking a mode sets `isCameraReady` false. Three things are untested: (a) a pick drops `isCameraReady`, so the shutter waits for the new ready event; (b) a flip calls `resetReport`, so the strip does not keep the other lens's list; (c) `photo_captured` carries `field_condition_selected`. Realistic mutation: delete `setIsCameraReady(false)` from `onModeChange`, or the `resetModesReport()` call. Every suite still passes, and the user can capture during a rebind or see Night for a lens that lacks it. This also leaves prior MVVM-T-1 (the native capture path has no ViewModel test of the capture loop) unfixed.
**Fix:** add to the `useNativeCameraCapture.ready.test.ts` pattern (real stores, analytics mocked): call `handleCameraReady`, then `result.current.cameraModes.select('night')`, and assert `isCameraReady` is false and `fieldCondition` is `'night'`. Then call `handleCameraReady` with a `fieldCondition` and assert the strip's `selected`. Assert that `flipCamera` returns `modes` to the full list.

### MVVM-T-2 — P3: The swipe wiring has no test (follows MVVM-1)

**Where:** `NativeCameraScreen.tsx:79-90` · **Basis:** test-read · **Confidence:** confirmed
Once MVVM-1 moves the rule to `lib/cameraModes.ts`, a plain case test of `swipeStep` (below threshold gives null, left gives 1, right gives -1) covers it without rendering the screen. Do not add a render test of the gesture.

### MVVM-T-3 — P3: `as never` cast hides the real event type in the hook test

**Where:** `src/features/camera-control/hooks/__tests__/useCameraModes.test.ts:35` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** `} as never,`. `handleReady` is typed `{ nativeEvent?: NativeCameraReadyEvent }`, and the payload (`availableFieldConditions`, `fieldCondition`, `requestedFieldCondition`) already fits that type. The cast turns off the type check, so a rename in `NativeCameraReadyEvent` would not fail the fixture.
**Fix:** remove the cast. If a literal needs help, type the fixture as `NativeCameraReadyEvent`.

## Handoffs

- `logic`: `src/features/camera-control/hooks/useCameraModes.ts:79-86` — `select` compares `mode` with `stored`, not `selected`. When the strip shows the ran mode (stored Night, `low_light` ran), a tap on the shown `low_light` chip rewrites storage, rebinds, and logs `field_condition_previous === field_condition_selected`.
- `logic`: `NativeCameraScreen.tsx:79-90` — the known gap in the note: a one-finger pan while zoomed also changes mode. It stays a product decision.
- `navigation-ui`: `CameraModeStrip.tsx:78-81` — every chip `onLayout` calls an animated `scrollTo` when selected. This may jitter on first layout. It needs a device pass, which the note lists as unverified.

## Not reviewed

- Kotlin and Swift (out of scope), and layout, text scaling, themes and gesture feel (need a device).
- The `docs/` changes beyond checking that the note matches the code.

## Docs read

- `docs/agents/code-review-protocol.md`, `docs/PROJECT_STRUCTURE.md`, `docs/agents/testing.md` (first 80 lines: policy, user-flow tests, mocks).
- `docs/implementations/2026-12-15-camera-mode-strip.md`, the intent and the layer split.
- `docs/reviews/2026-11-24-code-audit-mvvm.md` (prior MVVM audit: MVVM-10, MVVM-T-1, MVVM-T-3 recur here). No `fix-audit-mvvm` note exists in `docs/implementations/`.
- `modules/native-identification-camera/src/types.ts` for the event contract.
- `docs/agents/domain.md` (Language section; the findings use its terms). The ADRs were not opened: none names the camera screen, and no Draft Submission code is touched.
