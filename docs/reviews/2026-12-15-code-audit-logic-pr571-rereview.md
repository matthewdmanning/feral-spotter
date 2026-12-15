# Code audit — logic, re-review (PR #571, Night extension, issue #569)

Reviewed 2026-12-15 on `feat/camera-night-extension-mode` at `ca4152b`. Scope: `git diff a240081..ca4152b` (fix commit), read against `git diff origin/main...HEAD`. Files: `CameraSessionController.kt`, `BindPlan.kt` (new), `BindPlanTest.kt` (new), `FieldCaptureConfig.kt`, `CaptureSettings.kt`, `CameraSessionListener.kt`, `NativeIdentificationCameraView.kt`, `NativeIdentificationCameraModule.kt`, `index.ts`, `types.ts`, `useNativeCameraCapture.tsx`, the ready-event and invariant Jest tests, the native app (`CameraScreen.kt`, `CameraViewModel.kt`, `MainActivity.kt`). Kotlin is outside the protocol's default scope; the caller asked for it. No Android SDK here, so no Kotlin was compiled or run. `ran`: `npx tsc --noEmit` is clean, and the two Jest suites for this PR (`useNativeCameraCapture.ready.test.ts`, `fieldConditions.invariant.test.ts`) pass (3 tests). Everything else is `source` or `test-read`.

## Summary

- **No P1 or P2 remain.** All six earlier P1/P2 findings are fixed in source. Details in the table below.
- New findings: P3 x5, test findings P3 x3. None blocks merge. The most useful to fix is LOGIC-R-1 (a late manager or late failure can restart a Night session that already runs the right thing).
- No definite Kotlin compile error found (list under _Compile-risk notes_). CI is the real check.
- The one thing still unprovable here is device behaviour: `bindToLifecycle(owner, extensionSelector, sessionConfig)` and Night honouring flash off. The retry covers a throw only. The implementation note already lists both.

### Earlier findings

| Earlier ID                                      | Status       | Basis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LOGIC-1 hang, timeout, sync throw (P1)          | Fixed        | Only a Night request waits (`BindGate.shouldBindNow`, `BindPlan.kt:20`). `postDelayed(extensionsTimeout, 1_500)` settles as unavailable (`CameraSessionController.kt:419`). A sync throw from `getInstanceAsync` is caught and sets `extensionsSettled = true` (`:411-417`); the caller then raises `needsRebind` and binds. Timeout is cancelled in `settleExtensions` (`:437`) and `release()` (`:498`); it is guarded by `!extensionsSettled`, so it cannot fire after a settle.                                           |
| LOGIC-2 Night bind failure has no retry (P1)    | Fixed        | Catch at `:752-773`: when `nightAttempted`, one `bindCamera(skipNight = true)` runs. `skipNight` makes `nightManager` null, so `resolve` falls back to LOW_LIGHT with `requestedCondition = NIGHT`, `BindPlan.of` is plain, and a second failure cannot recurse (`retriesAsLowLightAfterFailure` is false). `nightAttempted` is cleared right after `boundSession` is set (`:705`), so a later throw is not retried as a Night failure. `return@traced` is valid in the inline lambda (same label the function already used). |
| LOGIC-3 gate bypassed by the posted rebind (P2) | Fixed        | One `canBindNow()` (`:493`) is used in `applyPendingConfiguration` (`:477`) and at the top of `bindCamera` (`:629`). A blocked `bindCamera` re-raises `needsRebind`, so the settle wakes it. Applying with `cameraProvider == null` no longer posts a rebind (the provider listener raises `needsRebind` itself), which removes the cold double bind.                                                                                                                                                                         |
| DUP-1 four emitters (P2)                        | Fixed        | `FieldCaptureConfig.requestedConditionAfterFallback` is read by `diagnosticFields` (`FieldCaptureConfig.kt`), `CaptureSettings.kt:45`, and the ready event (`CameraSessionController.kt:726`). The JS key is now `field_requested_condition` in both the ready and `photo_captured` events. One rule everywhere: present only after a fallback.                                                                                                                                                                               |
| DUP-2 availability rule twice (P2)              | Fixed        | `FieldCondition.isAvailable` is used by `resolve` (`FieldCaptureConfig.kt:194`) and `availableTelemetryNames` (`:253`).                                                                                                                                                                                                                                                                                                                                                                                                       |
| LOGIC-T-1 untestable bind decisions (P2)        | Mostly fixed | `BindGate` and `BindPlan` are pure and tested on the JVM. The controller's use of them is still not reachable from a test (LOGIC-R-T-1).                                                                                                                                                                                                                                                                                                                                                                                      |
| LOGIC-4/5/6/7 (P3)                              | Fixed        | Profiling interop skipped under Night (`:604`, `:681`); flash forced off and `flash_mode` reported (`BindPlan.flashMode`, `:885`); one report rule; `onCameraFieldConditions` event plus a doc comment on the unknown default.                                                                                                                                                                                                                                                                                                |

## Findings

### LOGIC-R-1 — P3: A late manager (or late failure) restarts a Night session that already runs correctly

**Where:** `CameraSessionController.kt:434-446` (`settleExtensions`) · **Basis:** source · **Confidence:** confirmed

```kotlin
if (manager != null) extensionsManager = manager
extensionsSettled = true
if (BindGate.rebindsWhenExtensionsSettle(nightRequested)) { needsRebind = true; applyPendingConfiguration() }
```

`settleExtensions` runs once from the timeout and again from the future's listener. For a Night request, the second call always raises a rebind, whatever it carries.

- Timeout fires, session binds as LOW_LIGHT, then the future **fails** (`manager == null`): a full teardown and bind with the identical config, a visible preview restart for nothing.
- The late manager says Night is **unavailable for this lens**: same pointless restart.
- The user is mid-framing when the manager lands: the preview restarts under them (the intended price of a late success, but only worth it when Night can now run).

**Failure scenario:** vendor library answers after 1.5 s with an error, user has Night selected: preview goes live as low_light, then blinks once about a second later and is low_light again.

**Fix:** rebind in `settleExtensions` only when it changes what runs: `manager != null` and the manager did not exist at the last bind (`nightManagerFor(plainSelector()) != null` and the bound session's `fieldConfig?.fellBackFromNight == true`). Otherwise call `reportAvailability()`. Put the decision in `BindGate` next to `rebindsWhenExtensionsSettle` so it is testable.

### LOGIC-R-2 — P3: Ready event reports Night as unavailable when the manager has not answered

**Where:** `CameraSessionController.kt:722-723` with `:644-649` · **Basis:** source · **Confidence:** confirmed

A non-Night first bind no longer waits, so `nightManagerFor` returns null, `nightAvailable` is false, and the ready event carries `availableFieldConditions` without `night` (states "unavailable", not "unknown"). `types.ts` says unknown means offer all and that the field is "sent with every ready event". The native app tolerates it (it also receives `onAvailableFieldConditions` on settle, and the dialog list re-renders). The JS side has no consumer yet, but a #570 selector that reads only the ready event would hide Night on a cold start for every non-Night user, until the late event arrives.

**Fix:** when `!extensionsSettled`, leave `availableFieldConditions` out of the ready map (the settle event then supplies it), and update the "every ready event" sentence in `types.ts`. Or keep it and say in `types.ts` that a ready event can under-report until `onCameraFieldConditions` arrives. Check the #570 consumer when it lands.

### LOGIC-R-3 — P3: Native app can show a selected condition that its list omits

**Where:** `CameraScreen.kt:191-196` · **Basis:** source · **Confidence:** confirmed

After a Night bind fails and the retry runs as LOW_LIGHT, the ready event omits `night` (`skipNight` makes `nightAvailable` false). The settings dialog filters Night out, but the stored setting is still Night, so no radio shows selected. Next time the camera rebinds it tries Night again, fails again and retries again (one failed bind and one extra session each time, every rebind, on a device where Night always throws).

**Fix:** keep the selected condition in the list even if unavailable, and remember a failed Night bind per lens (`nightBindFailed[position]`) until the manager or lens changes, so the next bind goes straight to the plain selector.

### LOGIC-R-4 — P3: Host flash control and a forced-off Night capture disagree

**Where:** `CameraSessionController.kt:885`, `BindPlan.kt:46-55` · **Basis:** source · **Confidence:** plausible

Night forces `FLASH_MODE_OFF`, correctly reported in `flash_mode`. The host's flash toggle (`flashMode` prop) still shows what the user chose. A user who set flash on sees no flash and no explanation. Product call. Either hide or disable the flash control while `fieldCondition` is `night` (when `fieldCondition=night` is selectable, #570), or accept it and leave the `flash_mode` field as the record.

### LOGIC-R-5 — P3: A failed Night attempt is invisible without `diagnostics`

**Where:** `CameraSessionController.kt:754-773` · **Basis:** source · **Confidence:** confirmed

The first failure is reported only through `diagnostic("session_bind_failed")`, which is gated by `diagnostics`. A normal run that fell back sends the ready event with `requestedFieldCondition=night`, so the fallback is visible; the cause (exception message) is not. Acceptable. Consider `Log.w(PERF_TAG, ...)` for the Night failure so a field log has the message with diagnostics off.

## Test findings

### LOGIC-R-T-1 — P3: Controller wiring of the gate and retry has no test; the retry test is a tautology

**Where:** `BindPlanTest.kt` `onlyAFailedNightBindRetriesAsLowLight` · **Basis:** test-read · **Confidence:** confirmed

`retriesAsLowLightAfterFailure` is defined as `useExtensionSelector`, so asserting it for NIGHT is the same assertion as `nightBindsThroughTheExtensionAndSkipsThePlainSessionExtras`. The part of the resolver that matters (a `skipNight` resolve yields LOW_LIGHT with `requestedConditionAfterFallback == "night"`) is covered and good. Mutations that still pass: delete the `bindCamera(skipNight = true)` call in the catch (LOGIC-2 returns); pass a constant `false` as `nightRequested` into `BindGate.shouldBindNow` in `canBindNow()`; drop `removeCallbacks(extensionsTimeout)` in `settleExtensions`. The first is the central fix. **Fix:** move the retry decision into a pure function (for example `BindGate.shouldRetryAfterFailure(plan, skipNight)`) and the settle decision from LOGIC-R-1 next to it, and test those. Device drive remains the proof for the bind itself. Not P2: the code is three lines and the pure pieces are tested.

### LOGIC-R-T-2 — P3: `photo_captured` `field_requested_condition` spread has no test

**Where:** `useNativeCameraCapture.tsx:213-218`; the new `useNativeCameraCapture.ready.test.ts` covers only the ready event · **Basis:** test-read · **Confidence:** confirmed

Mutation missed: drop the spread, or misspell the key, in `photo_captured`. The two ready-event tests are real (they fail if the spread is removed or the old key returns; verified by reading, and they pass). Add one case to the capture-path test with `captureSettings: { field_requested_condition: 'night' }`.

### LOGIC-R-T-3 — P3 (note): invariant test is still a source-text read of Kotlin

**Where:** `fieldConditions.invariant.test.ts:20-26` · **Basis:** test-read · **Confidence:** confirmed

The narrowed regex is correct for the current layout (`NAME(` then `telemetryName = "..."` on the next line); I ran it against the file and it returns the four names. It would stop matching if the enum were reformatted onto one line, but then `toHaveLength(NATIVE_FIELD_CONDITIONS.length)` fails loudly, so a silent pass is not possible. Fine.

## Compile-risk notes (Kotlin, uncompiled)

No definite error. Checked:

- `bindCamera(skipNight: Boolean = false): Unit = traced(SECTION_BIND) { ... }` is recursive with an explicit return type, which Kotlin requires. `traced` and `trace` are inline, `bindCamera` is not, so no inline recursion. `return@traced` inside the catch is the same label as the existing early returns. The lambda's last expression is a `try`/`catch` whose branches end in Unit calls, so `T = Unit` infers.
- `checkNotNull(nightManager) { "..." }.getExtensionEnabledCameraSelector(...)`: `nightManager` is a `val ExtensionsManager?`, so this compiles; the old `?: selector` elvis warning is gone.
- `private val extensionsTimeout = Runnable { ... }` is declared before the `init` block and references later members only inside the lambda. `postDelayed` and `removeCallbacks` return Boolean, unused, fine.
- `BindPlan.kt` imports `ImageCapture` for constants only; Kotlin inlines Java `static final int` constants, so the JVM test does not load CameraX classes. `FieldCaptureConfigTest` already relies on the same.
- `FieldCaptureDevice` is a data class with a defaulted last `nightExtensionAvailable`, so `device.copy(nightExtensionAvailable = ...)` and the 6-argument call compile.
- `NativeIdentificationCameraView.kt`: `val onCameraFieldConditions by EventDispatcher()` plus `Events(..., "onCameraFieldConditions")` in the module: property name equals the event name, as for the existing three. `onCameraFieldConditions(mapOf("availableFieldConditions" to names))` is the same call shape as `onCameraError(mapOf(...))`. `NativeIdentificationCameraView` is not an Expo `Module`, so `override fun ... =` returning Unit matches the interface default.
- `MainActivity.kt`: `onCameraReady(...)` and `onAvailableFieldConditions` both return Unit through `_state.update`; the interface default `{}` is overridden with an expression body, fine. `CameraScreen.kt`: `availableFieldConditions` is a parameter, so the `== null || ... in availableFieldConditions` smart cast is stable.
- TS: `index.ts` exports `NativeCameraFieldConditionsEvent`; `types.ts` adds the prop. `tsc` clean. `onCameraFieldConditions` passes through `<NativeView {...props}>`; no JS consumer yet (nothing in `NativeCameraScreen.tsx`), which is consistent with the doc.

## Timeout and lifecycle checks (asked for explicitly)

- **Cancelled on release/unbind?** Release: yes (`:498`). Unbind: no, and it does not need to be: the timeout only changes `extensionsSettled`, and a rebind after it goes through the normal gates.
- **Fires after settle?** No: `settleExtensions` removes it first and the runnable re-checks `!extensionsSettled`.
- **Double settle:** timeout, then late manager or late failure: handled, one extra rebind (LOGIC-R-1).
- **Unattached view:** `View.postDelayed` queues until attach (the delay starts then), `removeCallbacks` removes from the same queue. A released (detached) controller whose future answers later calls `post { ... }` on a detached view, which does not run, so no bind after release. A late `onCameraFieldConditions` on a detached view is harmless.
- **Recursive retry inside `traced`:** the failed attempt calls `abandonFirstFrameSection()` first. A Night attempt never begins the first-frame section (`tracesFirstFrame` is false under Night). The retry builds fresh `Preview`, `ImageCapture` and `SessionConfig`, so nothing from the failed attempt is reused. `bindToLifecycle` throwing leaves nothing bound, so the retry does not need an unbind. If a throw ever came between a successful `bindToLifecycle` and `boundSession = session` (only the `BoundSession` constructor and a few property reads), the retry would bind over a live session; practically unreachable.
- **Event wiring:** `Events` list, `EventDispatcher` property, controller listener and the types agree on the name `onCameraFieldConditions` and payload key `availableFieldConditions`.

## Handoffs

- `mvvm` / #570: `types.ts` makes `availableFieldConditions` plus `onCameraFieldConditions` public module API. When the selector lands, check it handles "unknown" and "ready under-reported" (LOGIC-R-2) and the flash control (LOGIC-R-4).
- `duplication`: no new duplication found in the fix. `asFieldCondition` in `constants.ts` is still the filter to reuse for the event payload (DUP-4 from the earlier report, unchanged).

## Not reviewed

- Whether `bindToLifecycle(owner, extensionSelector, sessionConfig)` is accepted by CameraX 1.7, whether Night honours flash off, whether 1.5 s suits slow vendor libraries: no SDK or device. Same open items as the implementation note.
- Kotlin compile and `npm run test:android-unit`: not run.
- `android/`, `ios/`, iOS path, strings and docs outside the implementation note entry.
- Full `testing.md` and `PROJECT_STRUCTURE.md` reading beyond the protocol's test checklist.

## Docs read

- `docs/agents/code-review-protocol.md`: protocol, severity, report format.
- `docs/agents/project_instructions.md` (via CLAUDE.md): routing.
- `docs/reviews/2026-12-15-code-audit-logic-pr571.md`: the findings re-checked.
- `docs/reviews/2026-12-15-code-audit-duplication-pr571.md`: DUP-1, DUP-2 and handoffs re-checked.
- `docs/implementations/2026-11-16-camerax-1.7-field-capture-configs.md`: the 2026-12-15 "Changes after review" entry, to compare claims against source.
