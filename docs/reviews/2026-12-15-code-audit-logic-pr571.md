# Code audit — logic (PR #571, Night extension, issue #569)

Reviewed 2026-12-15 on `feat/camera-night-extension-mode` at `7b543ea` (diff `origin/main...` that branch; the branch tip `a240081` only adds the duplication review). Scope: `CameraSessionController.kt`, `FieldCaptureConfig.kt`, `CaptureSettings.kt`, `FieldCaptureConfigTest.kt`, `types.ts`, `useNativeCameraCapture.tsx`, `fieldConditions.invariant.test.ts`, the two Gradle files. The protocol puts Kotlin out of default scope; the caller asked for it explicitly. No Android SDK here, so nothing was compiled or run (basis is `source` / `test-read` throughout). CameraX API behaviour that I could not check against current docs is marked `plausible`.

## Summary

- P1 x2, P2 x1, P3 x4, test findings x3.
- **Risk 1 (P1):** the first bind now waits on `ExtensionsManager.getInstanceAsync` with no timeout, for every user, even with no field condition set. If the OEM extension library is slow or never answers, the camera never binds and no error is raised. A synchronous throw from `loadExtensions` blocks every later bind permanently.
- **Risk 2 (P1, plausible):** a failed Night bind has no fallback to `low_light`. `needsRebind` is already cleared, so the camera stays dead until some prop changes. The author's own note says `bindToLifecycle(owner, extensionSelector, sessionConfig)` is unverified on a device.
- **Risk 3 (P2, confirmed):** the "wait for extensions" gate lives only in `applyPendingConfiguration`. The posted rebind runnable calls `bindCamera` without it. A cold mount can bind first with `extensionsManager == null` (Night silently resolved as `low_light`, `night` missing from `availableFieldConditions`), then bind a second time when the manager settles. That is the double bind the init comment says was already fixed once.
- RAW is never requested under Night: confirmed (spec lists JPEG only, and `resolve` falls back to the JPEG default). The fallback `NIGHT -> LOW_LIGHT` and the frame-rate / low-light-boost skips are correct in the success path.
- No definite Kotlin compile error found; one warning-level item noted below. The tests cover only the pure resolver; none of the controller logic above is reachable from a test.

## Findings

### LOGIC-1 — P1: First bind is gated on an extensions future with no timeout, for every user

**Where:** `CameraSessionController.kt:425` (gate), `:402-413` (`loadExtensions`), `:380-390` (caller) · **Basis:** source · **Confidence:** confirmed (the missing timeout and the throw path); the OEM hang itself is plausible

**Evidence:**

```kotlin
if (cameraProvider != null && !extensionsSettled) return   // :425
...
val provider = future.get(); cameraProvider = provider
loadExtensions(provider)                                   // :382, inside the try
```

`extensionsSettled` becomes true only inside the `ExtensionsManager` future's listener. Nothing sets it on a timeout. The gate applies whatever `fieldCondition` is, so the default build (`CAMERA_FIELD_CONDITION` unset, plain tuning) pays for it too. CameraX initialises the OEM extension library inside that future, and the controller depends on the vendor library finishing.

Two failure modes:

1. The future is slow or never completes (a vendor library that never answers its init callback is a known failure class). `applyPendingConfiguration` returns early on every call, so `bindCamera` never runs. The preview is black, `onError` is never called, and the screen gives no cue.
2. `loadExtensions` throws synchronously (before any listener is attached). It sits inside the provider listener's `try`, so the catch calls `listener.onError`, and `needsRebind = true; applyPendingConfiguration()` is skipped. `extensionsSettled` stays false. Every later `applyPendingConfiguration` from the host then returns at `:425`. The camera is dead for the controller's lifetime. `loadExtensions` documents that a failed load "must not stop the camera binding", but only the async failure path honours it.

Even when it works, the implementation note lists "first-bind delay from waiting for the extensions manager on a cold start" as unmeasured. That delay hits every camera open on every device.

**Human path / failure scenario:** On a phone whose vendor extension library stalls: open Take Photos (Android) -> the preview never appears; no error shown; nothing in telemetry (`onReady` and `onError` are both silent).

**Fix:** Settle on a timeout. `postDelayed` (the controller already has `postDelayed`) of about 1-2 s that sets `extensionsSettled = true`, then runs the same `needsRebind = true; applyPendingConfiguration()` as the success path. Ignore a later real result (or let it trigger exactly one corrective rebind only if `availableFieldConditions` changed). Wrap the `loadExtensions(provider)` call in its own try/catch so a synchronous throw marks the manager failed and settles. Better still, gate only when `fieldCondition == NIGHT`, and publish `availableFieldConditions` through a separate later event so users with no field condition keep the old cold-start path.

### LOGIC-2 — P1: A failed Night bind has no fallback and no retry

**Where:** `CameraSessionController.kt:602-607`, `:625-629`, `:691-701` · **Basis:** source · **Confidence:** plausible (depends on whether the OEM/CameraX combination throws)

**Evidence:** `bindToLifecycle(owner, bindSelector, sessionConfig)` is wrapped in the generic catch, which calls `listener.onError(...)` and logs `session_bind_failed`. Nothing re-resolves as `low_light`. `needsRebind` was cleared at `:426`, so nothing retries.

The code's only guard is `isExtensionAvailable(plainSelector, NIGHT)`. Several things the guard cannot see can still make the bind throw or the extension session fail to open:

- The use-case combination under the extension (`Preview` + `ImageCapture` with an interop callback on the session when profiling, the explicit `setJpegQuality(95)`, the `camera2Interop {}` block applied to the `ImageCapture` builder even when empty).
- A `SessionConfig` with an extension selector. The implementation note states this is unverified.
- A concurrent camera held by another app.

**Human path / failure scenario:** Pixel-class device where `isExtensionAvailable` is true. User sets Night (test-drive `EXPO_PUBLIC_CAMERA_FIELD_CONDITION=night`, or the native app's Settings). `bindToLifecycle` throws `IllegalArgumentException`. The user sees `onError` once, then a black preview. Turning Night off is the only recovery, and the app has no hint to do it.

**Fix:** In the catch, if `nightRuns`, record `nightBindFailed[position] = true` and call `bindCamera()` again once: resolve with `nightExtensionAvailable = false` (so `fellBackFromNight` is true and `requestedFieldCondition` is reported), and bind the plain selector. Clear the flag when the manager or the lens changes. Keep `session_bind_failed` for the first failure so the cause stays visible.

### LOGIC-3 — P2: The "wait for extensions" gate is bypassed by the posted rebind; cold mount can bind twice and mis-resolve Night

**Where:** `CameraSessionController.kt:422-438` and `:568-570` · **Basis:** source · **Confidence:** confirmed (ordering is plausible on a cold mount; the init comment documents the same provider/host ordering as real)

**Evidence:**

```kotlin
// applyPendingConfiguration
if (cameraProvider != null && !extensionsSettled) return   // :425, the only gate
...
post { rebindScheduled = false; unbindCamera(); bindCamera() }   // :433-437
// bindCamera
val provider = cameraProvider ?: return@traced             // no extensionsSettled check
```

**Human path / failure scenario:**

1. Host sets props and calls `applyPendingConfiguration` while `cameraProvider == null`: the gate passes (provider is null), `needsRebind` is cleared, a rebind is posted. The view is not attached yet, so the post waits.
2. The provider future lands: `cameraProvider` is set, `loadExtensions` starts, `applyPendingConfiguration` returns early.
3. The view attaches and the posted runnable runs. `bindCamera` sees a provider and `extensionsManager == null`.
4. `nightAvailable` is false, so a Night request resolves as `low_light`. The ready event omits `night` from `availableFieldConditions` and carries `requestedFieldCondition=night`. A capture in this window is labelled `low_light` with `field_requested_condition=night`.
5. The manager settles: `needsRebind = true` raises a second teardown and bind (visible preview restart), and `availableFieldConditions` flips to include `night`.

This is the double cold bind the comment at `:383-388` says was removed, and the gate was added to prevent exactly this.

**Fix:** Add the same check at the top of `bindCamera` (`if (!extensionsSettled) return`). Keep it next to the `cameraProvider ?: return`, so no caller path can skip it. The gate then lives in one place. Extract it as `private val canBind get() = cameraProvider != null && extensionsSettled` and use it in both spots.

### LOGIC-4 — P3: Profiling-only Camera2 session callback is attached under an extension

**Where:** `CameraSessionController.kt:549-550` · **Basis:** source · **Confidence:** plausible

`builder.camera2Interop { repeatingCaptureCallback = frameCallback }` is set before the `allowFrameRateRange` early return, so it also applies to a Night session. Extension pipelines generally do not honour Camera2 interop session callbacks. If it is dropped, `awaitingFirstFrame` stays true until unbind (it is closed by `abandonFirstFrameSection`), and the first-frame trace section and frame-interval counter are wrong for Night runs only. Skip the interop under `!allowFrameRateRange`, or state in the comment that the Night trace has no frame data. Profileable builds only.

### LOGIC-5 — P3: Flash mode is applied unchanged to a Night capture

**Where:** `CameraSessionController.kt:814-818` · **Basis:** source · **Confidence:** plausible

`capture()` sets `imageCapture.flashMode` from the host option (module default `"auto"`). Night's use case is a dark scene, where `auto` fires the flash. The Night extension fuses several frames and the flash would defeat it. Whether the OEM pipeline accepts or ignores `FLASH_MODE_ON/AUTO` is device-specific. Decide whether Night forces `FLASH_MODE_OFF` (and report it), or leaves it as `low_light` does. Product call, but it deserves a line in the implementation note.

### LOGIC-6 — P3: Telemetry fields are inconsistent between sinks

**Where:** `FieldCaptureConfig.kt:311` vs `CaptureSettings.kt:41-44` vs `useNativeCameraCapture.tsx:213-215` · **Basis:** source · **Confidence:** confirmed

`diagnosticFields()` (`session_bound`) always emits `field_requested_condition`, but the ready event and the photo's `captureSettings` emit it only after a fallback. JS `photo_captured` copies `field_condition` only, so the requested condition never reaches the `photo_captured` event. A run that wants to separate "Night ran" from "Night asked, `low_light` ran" has to join against the `camera_ready` event. Pick one rule and apply it in all three.

### LOGIC-7 — P3: `availableFieldConditions` is absent when the bind fails, and never refreshed

**Where:** `CameraSessionController.kt:660-662` · **Basis:** source · **Confidence:** confirmed

The field is only built after a successful `bindToLifecycle`. A host selector (#570) that hides Night until it hears `availableFieldConditions` gets nothing after a failed bind (LOGIC-2). It also never learns about the lens-flip case unless a ready event arrives. State the default in `types.ts` (unknown means offer all vs offer none). Currently `types.ts` says "Absent on iOS" only.

### Compile-risk notes (Kotlin, uncompiled)

No definite error found. Items to watch when the build runs:

- `CameraSessionController.kt:603-604`: `extensionsManager?.getExtensionEnabledCameraSelector(...) ?: selector`. The Java return is non-null, so `?:` gives an "elvis always returns left" warning. If warnings are errors in either build (`allWarningsAsErrors`), this breaks it. Smart-casting `extensionsManager` (a `var`) is also not possible, but the `?.` form avoids that.
- `FieldCondition.NIGHT` is a new `when` branch in `UserLabels.kt:33`. Confirmed there is no other exhaustive `when` on `FieldCondition` (`CameraScreen.kt:191` uses `entries`).
- `FieldCaptureConfig` gained a required `requestedCondition` as the second constructor parameter. The only constructor call is `FieldCaptureConfig.kt:205`, which sets it. Confirmed no other caller (grep), so no positional mismatch.
- `FieldCaptureDevice` gained a defaulted last parameter. The one other caller (`CameraSessionController.kt:477`) names it, and the test passes it positionally. Both compile.
- `camera-extensions:1.7.0` is added to both builds, matching `camerax`. The ADR 0010 purity check (no `expo.*` in `core/`) is unaffected.

## Test findings

### LOGIC-T-1 — P2: Coverage gap: no test reaches the controller logic above

**Where:** `FieldCaptureConfigTest.kt:182-269` · **Basis:** test-read · **Confidence:** confirmed

All new Kotlin tests call `FieldCondition.resolve` on hand-built `FieldCaptureDevice` values. They are good for the resolver (Night stays JPEG on every device, fallback names the request, availability list), and they would catch a RAW entry added to the Night spec. They cannot catch any of the findings above, because the gate, the selector choice and the frame-rate/boost skips live in `CameraSessionController`, which needs CameraX. Realistic mutations that all pass:

- delete the `extensionsSettled` gate (LOGIC-1/3);
- bind `selector` instead of `bindSelector` for Night, so Night silently runs as plain;
- call `enableLowLightBoostIfSupported` under Night, or drop `allowFrameRateRange`;
- never send `availableFieldConditions`.

The implementation note admits the gap ("no direct JVM test of the CameraX-backed session"). **Fix:** pull the decisions into small pure functions in `core/` (for example `BindGate.canBind(providerReady, extensionsSettled)`, and a `BindPlan.of(fieldConfig)` returning `{ useExtensionSelector, allowFrameRateRange, allowLowLightBoost }`). Unit-test those on JVM, including a gate test with a fake clock for the timeout from LOGIC-1. The controller keeps the CameraX calls. Device test drive stays the proof for the bind itself.

### LOGIC-T-2 — P3: JS ready-event field has no test

**Where:** `useNativeCameraCapture.tsx:137-141` · **Basis:** test-read · **Confidence:** confirmed

`requested_field_condition` is added to the `camera_ready` telemetry and no Jest test exercises it. Mutation missed: drop the spread, or send it for every ready event. Add one case to the hook's existing ready-event test with a fallback payload and one without.

### LOGIC-T-3 — P3: Invariant test is a source-text read of the Kotlin file

**Where:** `fieldConditions.invariant.test.ts:19-25` · **Basis:** test-read · **Confidence:** confirmed

It does what it says (a name added on one side only fails), and the project accepts reading real source for invariants. Two limits: the regex matches any `telemetryName = "..."` in `FieldCaptureConfig.kt`, so a future non-condition use in that file would false-fail; and it checks names only, not that `availableFieldConditions` is a subset of `NATIVE_FIELD_CONDITIONS`. Acceptable as is; note for the next editor.

## Handoffs

- `duplication`: already reviewed in `docs/reviews/2026-12-15-code-audit-duplication-pr571.md`.
- `mvvm`: `types.ts` now makes `availableFieldConditions` public module API consumed by the not-yet-written selector (#570). Check where that consumer reads it when it lands.

## Not reviewed

- Whether `bindToLifecycle(owner, extensionSelector, sessionConfig)` is accepted by CameraX 1.7: no SDK, no docs fetch, no device. It is the root of LOGIC-2 and needs the device run the note already lists.
- OEM extension init behaviour (how often `getInstanceAsync` stalls) and the `Camera2Interop` + extension interaction (LOGIC-4): `plausible` only.
- The iOS path (field condition is ignored there), Jest and Kotlin runs (no `node_modules` / SDK claims made), `android/` and `ios/`.
- Other lenses' areas of the diff (strings, docs).

## Docs read

- `docs/agents/code-review-protocol.md`: protocol and report format.
- `docs/agents/project_instructions.md` (via CLAUDE.md): routing.
- `docs/adr/0010-shared-android-camera-core.md`: shared core, bind-once fix, purity rule.
- `docs/implementations/2026-11-16-camerax-1.7-field-capture-configs.md` (the 2026-12-15 entry in full): intent, unverified items.
- `docs/reviews/2026-11-24-code-audit-logic.md`: prior logic audit (grep only; no camera-bind findings carried over).
- `docs/agents/domain.md` Field condition entry (changed by the PR).

Not opened: `testing.md` and `PROJECT_STRUCTURE.md` in full. Test review above uses the protocol's checklist only.
