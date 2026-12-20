# Code audit — duplication (PR #571, night extension)

Reviewed 2026-12-15 on `feat/camera-night-extension-mode` at `7b543ea`. Scope: PR diff (Kotlin core, standalone app, `types.ts`, hook, constants, tests). Kotlin is outside the protocol's default scope; reviewed here because the caller asked.

## Summary

- No hand-rolled library behaviour found; the Extensions manager, selector and availability calls are the CameraX APIs.
- The condition-name list has three mirrors (Kotlin enum, `NATIVE_FIELD_CONDITIONS`, app `UserLabels`/`strings.xml`). The Kotlin-to-TS pair is guarded by a new test; the app pair is guarded by an exhaustive `when`. Acceptable.
- The "requested condition" report is emitted in four places under three names and two firing rules (1 P2).
- The availability rule (Night needs the extension) lives in two code paths that can drift (1 P2). The app selector bypasses it (P3).
- Test duplication is minor (2 P3).
- Counts: P1 0, P2 2, P3 4.

## Findings

### DUP-1 — P2: the "Night asked, low_light ran" report has four emitters with inconsistent naming and rules

**Where:** `FieldCaptureConfig.kt` (`diagnosticFields`, `"field_requested_condition" to requestedCondition.telemetryName`), `CaptureSettings.kt:41` (`put("field_requested_condition", ...)` inside `if (fieldConfig.fellBackFromNight)`), `CameraSessionController.kt` ready fields (`readyFields["requestedFieldCondition"]` inside `if (fellBackFromNight)`), `useNativeCameraCapture.tsx:137` (`requested_field_condition`) · **Basis:** source · **Confidence:** confirmed
**Evidence:** `diagnosticFields()` (the `session_bound` payload) always includes `field_requested_condition`, even with no fallback. The photo settings and ready event include it only after a fallback. The JS analytics key is spelled `requested_field_condition`, which is not the Kotlin `field_requested_condition`.
**Failure scenario:** A dashboard that joins `session_bound` on "has requested condition" sees every field session as a Night candidate. The photo and the analytics event use different keys for the same fact.
**Fix:** Add one accessor on `FieldCaptureConfig`, for example `val requestedTelemetryNameIfFellBack: String?`. Have all three Kotlin sites use it. Pick one key spelling (`field_requested_condition`) and use it in the hook too. Make `diagnosticFields` follow the same only-after-fallback rule, or document why it differs.

### DUP-2 — P2: the Night availability rule is written twice

**Where:** `FieldCaptureConfig.kt` `resolve` (`if (this == NIGHT && !device.nightExtensionAvailable)`) and `FieldCondition.availableTelemetryNames` (`it != NIGHT || nightExtensionAvailable`) · **Basis:** source · **Confidence:** confirmed
**Evidence:** Both encode "NIGHT needs the extension". A fifth condition with a hardware requirement, or a change to the Night rule, must be edited in both. The ready event's `availableFieldConditions` then disagrees with what `resolve` runs.
**Fix:** Put the rule in one member, for example `fun isAvailableOn(device: FieldCaptureDevice): Boolean`. Use it in `resolve` and in `availableTelemetryNames(device)`. The controller already builds the `FieldCaptureDevice`, so it can pass that instead of the loose boolean.

### DUP-3 — P3: the native app's selector ignores the availability list

**Where:** `apps/feral-camera-android/app/.../CameraScreen.kt:191` (`listOf<FieldCondition?>(null) + FieldCondition.entries`) · **Basis:** source · **Confidence:** confirmed
**Evidence:** The app shows Night on every device, and relies on the silent fallback. The core now exports `availableTelemetryNames` for exactly this purpose.
**Fix:** Either feed the app from the same availability source (the ready event or a core helper), or note that the fallback is the intended behaviour. The domain note says it falls back, so this is acceptable. Flagging it as a parallel list.

### DUP-4 — P3: the type of `availableFieldConditions` is not checked against the Kotlin list

**Where:** `types.ts` (`availableFieldConditions?: NativeFieldCondition[]`), `CameraSessionController.kt` (`FieldCondition.availableTelemetryNames`) · **Basis:** source · **Confidence:** plausible
**Evidence:** `NATIVE_FIELD_CONDITIONS` is parity-tested. The ready event payload is cast, not parsed. An unknown name would reach a future selector (#570) typed as valid.
**Fix:** When #570 consumes it, filter with the existing `NATIVE_FIELD_CONDITIONS.includes` check. The `asFieldCondition` helper in `src/shared/config/constants.ts` already does this for the env var. Export it and reuse it rather than writing a second filter.

### DUP-5 — P3: the invariant test reads Kotlin source with a regex

**Where:** `src/shared/config/__tests__/fieldConditions.invariant.test.ts:19` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** `source.matchAll(/telemetryName = "([a-z_]+)"/g)` matches any line of that shape in the file, not only enum entries. It keeps the two lists in sync, which is the aim, but a constructor default or another class added to the file would break it.
**Fix:** Keep it. It is the cheapest guard for a hand-mirrored list. Narrow the regex to the enum body, or leave a comment saying the file must hold only `FieldCondition` entries.

### DUP-6 — P3: the app label list needs a changelog line

**Where:** `UserLabels.kt:33`, `strings.xml:26` · **Basis:** source · **Confidence:** confirmed
**Evidence:** The `when` is exhaustive, so a missing label fails compilation. Nothing to change. Recorded only to show the check was done.

## Test findings

### DUP-T-1 — P3: `nightNeverRequestsRaw` repeats the exhaustive resolver test

**Where:** `FieldCaptureConfigTest.kt` `nightNeverRequestsRaw` versus `everyResolvedValueIsOneTheDeviceAdvertises` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** The loop already runs `NIGHT` over every device (it iterates `FieldCondition.entries`, and `devices()` now includes both night states). `assertPreferenceHonoured` asserts the format equals the spec's first available format, and `outputFormat != RAW` is asserted. The new test also gates on `if (config.condition == NIGHT)`.
**Mutation it would miss:** none that the loop misses, except a spec edit adding RAW to Night's list, which the loop also fails only because RAW+JPEG would then be requested on RAW devices. The new test is the clearer name for that guard.
**Fix:** Keep one. Fold the assertion into the loop (`if (condition == NIGHT && config.condition == NIGHT) assertTrue(!config.writesRaw)`), or keep the named test and drop nothing else. Low value either way.

### DUP-T-2 — P3: the Night test cases repeat `devices().first { ... }` setup

**Where:** `FieldCaptureConfigTest.kt` `nightFallsBackToLowLightWhereExtensionIsMissing`, `nightRunsAsNightWhereExtensionIsAvailable`, `settingsNameTheRequestedConditionOnlyAfterAFallback` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** The `with` and `without` devices are each picked three times. Doubling `devices()` with the night flag also doubles the exhaustive matrix runtime (a multiplication of every existing combination).
**Fix:** Hoist `deviceWithNight` and `deviceWithoutNight` (RAW-capable) into private vals. Merge the two single-condition tests into one `night` test if the file grows. Consider making night a separate small loop rather than a fifth dimension of the full cross product.

## Handoffs

- `review-logic`: `CameraSessionController.kt` `applyPendingConfiguration` returns early while `cameraProvider != null && !extensionsSettled`. If `ExtensionsManager.getInstanceAsync` never completes, the camera never binds. The catch covers failure but not a hang.
- `review-logic`: `loadExtensions` sets `needsRebind = true` after every settle, including on a provider re-fetch, so a rebind may run twice at startup.
- `review-logic`: `session_bound` and `readyFields` use `nightAvailable` from the plain selector, while the bind uses the extension selector with an `?: selector` fallback. A null manager after availability is true cannot occur, so the elvis is dead but harmless.

## Not reviewed

- No Kotlin compile or Android unit test run (no Android SDK; the implementation note says the same).
- No MVVM, navigation or token review.
- No prior-audit re-check beyond a grep of `2026-11-24-code-audit-duplication.md` for field-condition items; none found.

## Docs read

- `docs/agents/code-review-protocol.md`
- `docs/implementations/2026-11-16-camerax-1.7-field-capture-configs.md` (new 2026-12-15 entry, from the branch)
- `docs/agents/domain.md` (Field condition entry, from the diff)
- `docs/reviews/2026-11-24-code-audit-duplication.md` (grep only)
- Not read in full: `testing.md`, `PROJECT_STRUCTURE.md`, ADRs. The camera area has no ADR that I opened. Treat this as a gap against the protocol.
