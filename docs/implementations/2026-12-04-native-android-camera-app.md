# Native camera app and shared camera core

**Scope:** feature + refactor
**Issues/spec:** [plan](../planning/2026-12-04-native-android-camera-app.md), [ADR 0010](../adr/0010-shared-android-camera-core.md)
**Date:** 2026-12-04
**Branch/PR:** `claude/native-android-camera-app-0mse14` (#552)

## Scope

**In scope:**

- [x] Extract the CameraX session from the Expo view into an Expo-free core.
- [x] New native app, `apps/feral-camera-android`, on that core.
- [x] Capture: shutter, flash, front/back lens, tap-to-focus.
- [x] The features the plan had left out of v1, added at the user's request:
      pinch zoom, Field conditions, RAW+DNG capture, DNG save and share,
      subject metering, and the diagnostics overlay.
- [x] File I/O: save to `Pictures/FeralCamera`, share through the share sheet,
      discard, and a 24-hour cache sweep.
- [x] CI workflow for the new app; core purity check.

**Out of scope / not addressed:**

- iOS. The app is Android-only, and the iOS camera has no shared core.
- Analytics. The core reports diagnostics; this app shows them on screen and
  sends nothing to PostHog.
- Release signing and Play Store distribution. The app builds debug APKs only.
- Firebase upload, auth and consent. "Transmit" is the share sheet.

## Intent

**Purpose:** a fully native Android app that only takes photos and saves or
shares them, on the same CameraX code the Expo app ships, so a camera fix
lands in both.

## Design decisions and reasoning

### One source folder, compiled by both builds

- **Decision:** the core lives at
  `modules/native-identification-camera/android/core/` and both Gradle builds
  add it to their `kotlin` source set.
- **Reason:** `android/` is generated and autolinking makes one Gradle project
  per module folder, so a subproject would need a config plugin. A copy would drift.
  See ADR 0010.

### The controller is a move, not a rewrite

- **Decision:** `CameraSessionController` holds the view's former session code
  with its bodies unchanged. Host-specific calls became interfaces:
  `CameraSessionListener` for events, `CaptureResultCallback` for the promise,
  a `LifecycleOwner` supplier for `appContext.currentActivity`.
- **Reason:** the session code holds tested fixes (bind-once, RAW+JPEG
  settlement, focus ownership). Moving it intact keeps them.
- **Detail:** the controller posts through `previewView.post`, not a Handler.
  `View.post` on a detached view waits until it attaches, which is how the
  old `ExpoView.post` behaved; the preview is attached with its host.

### Kotlin source sets, not Java

- **Decision:** both builds add the core to `sourceSets.main.kotlin`.
- **Reason:** with AGP 9's built-in Kotlin, a folder added to the `java` set
  is not compiled as Kotlin (Android's built-in Kotlin migration guide).

### The app's settings mirror the Expo props

- **Decision:** `CameraSettings.applyTo` writes every setting and then calls
  `applyPendingConfiguration` once, like Expo's `OnViewDidUpdateProps`.
- **Reason:** one batch costs at most one rebind, as in the Expo app.

### Subject metering by long press

- **Decision:** with subject metering on, a long press meters on a box of 20%
  of the view around the finger (`SubjectBox`).
- **Reason:** the Expo app feeds subject regions from JavaScript; this app has
  no detector, so the user marks the subject.

### Share leaves files; discard deletes them

- **Decision:** Share and Back keep the cached files; Discard deletes them; a
  sweep at start deletes captures older than 24 hours.
- **Reason:** the receiving app may read a shared file after the chooser
  closes.

## What shipped

- Core (`modules/native-identification-camera/android/core/`):
  `CameraSessionController`, `CameraSessionListener`, `CaptureResultCallback`,
  `CaptureErrorCodes`, `SubjectRegion`, `CapturedPhoto` (with the JS result
  map), `PhotoDimensions`, plus the seven moved files (`BoundSession`,
  `CaptureSettings`, `CaptureTuning`, `FieldCaptureConfig`,
  `FocusActionOwnership`, `RawJpegSettlement`, `ViewZoom`), now in package
  `feralspotter.camera.core`.
- Expo adapter: `NativeIdentificationCameraView.kt` shrank from 1264 to about
  200 lines. Props, events, error codes and the result map are unchanged.
  `types.ts` is unchanged.
- App (`apps/feral-camera-android/app/`): `MainActivity`, `FeralCameraApp`
  (permission gate), `CameraScreen` (preview, flash, lens, settings dialog,
  diagnostics overlay), `CameraPreviewContainer` (pinch, tap, long press),
  `ReviewScreen` (upright preview, Save, Share, Discard), `CameraViewModel`,
  `PhotoStore` (MediaStore, pending flag on API 29+, legacy path on 24-28),
  `PhotoSharer` (FileProvider, `ACTION_SEND` or `ACTION_SEND_MULTIPLE` with the
  DNG), `CaptureStorage` and `CacheSweep`, `PhotoFileNames`, `SubjectBox`.
- Build: Gradle 9.4.1 wrapper, AGP 9.2.1, compileSdk 37, targetSdk 37, minSdk 24,
  Kotlin 2.4.20, CameraX 1.7.0, Compose BOM 2026.08.00. App ID `com.mmanning.feralcamera`.
- CI: `.github/workflows/standalone-camera-app.yml`;
  `scripts/check-camera-core-purity.sh`, also run by `npm run test:android-unit`.
- Docs: ADR 0010, `PROJECT_STRUCTURE.md`, `native-code.md`, `builds.md`.

## Tests

| Test file                                                              | What it verifies                                                                                                     |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `modules/…/android/core/src/test/…/PhotoDimensionsTest.kt` (new)       | EXIF quarter turns swap axes; other orientations keep them.                                                          |
| `modules/…/android/core/src/test/…/*Test.kt` (moved, unchanged)        | Existing tuning, field config, RAW settlement, focus, zoom tests.                                                    |
| `apps/feral-camera-android/app/src/test/…/PureLogicTest.kt` (new)      | File names, cache sweep age rule, flash cycle, lens flip, settings defaults, subject box clamping, diagnostic lines. |
| `apps/feral-camera-android/app/src/test/…/ReviewFindingsTest.kt` (new) | Zoom-mapped subject box, collision-free legacy naming, bounded review decode sampling, user error mapping.           |

**Not tested:**

- Controller, MediaStore, FileProvider and Compose UI. They need a device;
  there is no instrumentation target.

## Verification status

**Run and passing:**

- [x] Core purity check: `bash scripts/check-camera-core-purity.sh`
- [x] Formatting of changed docs and YAML: prettier
- [x] Native camera app unit tests and debug APK build: `./gradlew :core:testDebugUnitTest :app:testDebugUnitTest :app:assembleDebug`
- [x] CI checks on `9e26755d` (including `Android unit tests/android-unit` and `Standalone camera app/build`)
- [x] Native camera app emulator drive (`Pixel_7_-_37.0`, API 37, `emulator-5554`): permission prompt, preview, flash cycle, front/back lens switch, tap-to-focus, long-press subject metering, all Field conditions (`None`, `Low light`, `Distant motion`, `Fine detail`), capture + `RawJpegSettlement` JPEG fallback, MediaStore save (`Pictures/FeralCamera`, `image/jpeg`), Android share chooser + Back + Done, Discard + cache cleanup, `DiagnosticsOverlay` overflow fix. See [run note](../test-drives/run-notes/2026-12-04-feral-camera-android-emulator.md).

**Needs physical-device / remaining test drive:**

- Expo app regression drive (plan Phase 1): compare `session_bound` and
  `capture_saved` diagnostics before and after on the Pixel 7, and confirm a
  Field condition capture still returns `rawUri`.
- Physical Pixel 7 verification for two-finger pinch zoom (`pinch_ended` /
  `zoomLabel`) and full RAW+DNG sidecar attachment (`DNG attached`,
  `image/x-adobe-dng` in `MediaStore`, multi-item share): the emulator virtual
  camera fails `DngCreator` (`Missing metadata fields for tag CalibrationIlluminant1`)
  and unrooted Play Store AVDs block `sendevent` multitouch injection.

## Graveyard: pivots and corrections

- The plan put pinch zoom, Field conditions, RAW+DNG and subject metering out
  of v1. The user moved them into v1 before implementation.
- `PhotoFileNames` first used `java.time`, which needs API 26; minSdk is 24, so
  it uses `SimpleDateFormat`.

## 2026-12-04 — fix

**Purpose:** Fix the review findings posted on PR #552.

**Change:**

- CI on `ab68e19` and `9e26755` passed all nine checks. The Expo build compiles the core
  through `kotlin.srcDir`; prebuild sets `android.builtInKotlin=false`, so it
  uses KGP. The open item on the `kotlin.srcDir` line above is closed.
- All phases shipped as one PR (#552), not one per phase.
- Camera permission is re-read on resume, so a grant in Settings takes effect.
- Long press while zoomed maps the subject box through `ViewZoom`.
- A failed DNG write removes its JPEG, so no orphan JPEG is left.
- Legacy saves (API 24–28) pick a free name and never overwrite.
  A partial copy is deleted on failure.
- Top and bottom bars sit on scrims; the shutter stays centred at large font
  scales. The permission screen scrolls.
- Errors, Field conditions, capture modes and flash use string resources.
  Raw error text goes to Logcat only.
- Flash defaults to auto, matching the Expo app. A test pins the defaults.
- A denied storage permission shows its own status on review.
- Review decodes with a power-of-two sample size bounded by the screen.
- Quick-scale zoom is off; the settings dialog closes on capture.
- The Gradle wrapper is the verified 9.4.1 jar and scripts.
- Deferred: ViewModel tests, a Maestro smoke flow, a light theme, front-camera
  mirroring, Back on an unsaved photo, action SHA pins.

## 2026-12-04 — fix (second review pass)

**Purpose:** Address remaining PR #552 review items and concurrency/UI edge cases found on inspection.

**Change:**

- Made `RAW_SIDECAR_DIR` private in `CameraSessionController.kt`.
- Disabled Discard in `ReviewScreen` while a save is running and guarded `CameraViewModel.discard()` against concurrent file deletion.
- Added `enableEdgeToEdge` with dark system bar styles in `MainActivity`.
- Preserved `askedOnce` with `rememberSaveable` and refreshed legacy storage permission state on resume in `FeralCameraApp`.
- Enforced `heightIn(min = 48.dp)` on settings dialog radio and toggle rows.
- Guarded `PhotoStore.insertLegacy` catch cleanup against deleting a pre-existing file on `FileAlreadyExistsException`, and guarded `Bitmap.createBitmap` in `ReviewScreen.decodeUpright`.
- Fixed Kotlin 2.2 `@get:StringRes` annotation-target warning on `UserError.message`, and pinned `subjectMetering`/`diagnostics` defaults in `PureLogicTest`.

## 2026-12-04 — fix (third review pass)

**Purpose:** Close two review items that the earlier passes left open.

**Change:**

- Added `CaptureModeLabelTest`. `UserLabels.captureMode` matches the core's
  mode names as strings, so a renamed core name now fails a test.
- Replaced the deprecated `kotlin.srcDir` with `kotlin.directories` in
  `apps/feral-camera-android/core/build.gradle.kts`. The Expo module's Groovy
  build keeps `srcDir`, because it uses KGP, not built-in Kotlin.
- Verified: `:core:testDebugUnitTest :app:testDebugUnitTest :app:assembleDebug`
  pass locally. Not driven on a device.

## 2026-12-04 — fix (SDK 37 and Kotlin 2.4.20 alignment)

**Purpose:** Align Android `compileSdk`/`targetSdk` to 37 and Kotlin to 2.4.20 across both Android builds.

**Change:**

- Added `plugins/withSdkVersion.js` (registered in `app.json`) so `expo prebuild` sets `compileSdkVersion = 37` and `targetSdkVersion = 37` on `rootProject.ext` in `android/build.gradle` for all Expo Android builds.
- Updated `apps/feral-camera-android/gradle/libs.versions.toml` to `targetSdk = "37"` and `kotlin = "2.4.20"` (upgrading AGP 9.2.1's KGP/compiler classpath to 2.4.20) and updated `docs/agents/builds.md`.
- Verified: `expo prebuild --clean --platform android`, `:native-identification-camera:testDebugUnitTest` (under `android/`), and `:core:testDebugUnitTest :app:testDebugUnitTest :app:assembleDebug` (under `apps/feral-camera-android/`) pass locally on JDK 17. Not driven on a device.

## 2026-12-04 — fix (DiagnosticsOverlay overflow and emulator test drive)

**Purpose:** Prevent long diagnostics logs from pushing `BottomBar` off screen, and verify the standalone app on the API 37 Android emulator (`Pixel_7_-_37.0`).

**Change:**

- Moved `DiagnosticsOverlay` and `ErrorBanner` in `CameraScreen.kt` inside `Column(Modifier.weight(1f).fillMaxWidth())`, gave `DiagnosticsOverlay` `Modifier.weight(1f, fill = false)` and `.verticalScroll(rememberScrollState())`, so `BottomBar` remains pinned at the bottom even with 8 wrapped diagnostic lines.
- Verified: `:core:testDebugUnitTest`, `:app:testDebugUnitTest`, `:app:installDebug`, and an end-to-end drive on `Pixel_7_-_37.0` (`emulator-5554`, API 37). See [the emulator run note](../test-drives/run-notes/2026-12-04-feral-camera-android-emulator.md).

## 2026-12-04 — refactor (#553)

**Purpose:** Remove the deprecated `Camera2Interop.Extender` call from the shared core.

**Change:**

- The profiling frame callback moved from `Preview.Builder` to
  `SessionConfig.Builder.camera2Interop { repeatingCaptureCallback = ... }`
  in `buildSessionConfig`. CameraX 1.7.0's use-case scope has no capture
  callback; the session scope does.
- Verified: the native camera app's `:core`/`:app` tests and debug build pass,
  and the Expo module's `:native-identification-camera:testDebugUnitTest`
  passes. **Needs test drive:** a profiling trace in both apps must still close
  `FeralCam:bindToFirstFrame` and log `FeralCam:frameIntervalUs`.

## 2026-12-10 — fix: save review navigation

**Purpose:** Keep a capture available for retry if saving fails.

**Change:** Back stays on the review screen while a save is in progress.
