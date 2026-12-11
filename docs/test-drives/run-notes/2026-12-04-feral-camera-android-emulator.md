# Drive: Native Android camera app on Android 17 emulator

**Git state:** `e633b65f5bb391617bd220002574fc4b1bbaae3f` on `claude/native-android-camera-app-0mse14`, with uncommitted changes:

- `plugins/withSdkVersion.js` (new) and `app.json`: set `compileSdkVersion = 37` and `targetSdkVersion = 37` on `rootProject.ext` during Expo prebuild.
- `apps/feral-camera-android/gradle/libs.versions.toml`: `targetSdk = "37"`, `kotlin = "2.4.20"`.
- `apps/feral-camera-android/app/src/main/java/feralspotter/camera/app/CameraScreen.kt`: moved `DiagnosticsOverlay` and `ErrorBanner` into `Column(Modifier.weight(1f).fillMaxWidth())`, gave `DiagnosticsOverlay` `Modifier.weight(1f, fill = false)` and `.verticalScroll(rememberScrollState())` so accumulated diagnostic lines cannot push `BottomBar` off screen (caught during the initial Pixel 7 sanity pass and fixed before the emulator drive).
- Updated docs: `docs/agents/builds.md`, `docs/implementations/2026-12-04-native-android-camera-app.md`.

**Build:** `./gradlew.bat :core:testDebugUnitTest :app:testDebugUnitTest :app:installDebug` under `apps/feral-camera-android/`. Gradle 9.4.1, AGP 9.2.1, compileSdk 37, targetSdk 37, minSdk 24, Kotlin 2.4.20, JDK 17.

**Device:** Emulator `Pixel_7_-_37.0` (`emulator-5554`, `x86_64`, API 37, `1080x2400`). Cleared app data with `adb -s emulator-5554 shell pm clear com.mmanning.feralcamera` and cleared `logcat` before launch.

**Log:** [2026-12-04-feral-camera-android-emulator.log](../logs/2026-12-04-feral-camera-android-emulator.log)

## Results

| Step                                                       | Result | Evidence                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh launch & camera permission                           | Pass   | Permission prompt shown; `"While using the app"` granted; rear `CameraScreen` rendered with `"Flash auto"`, `"Capture settings"`, `"Switch camera"`, `"Take photo"` enabled.                                                                                                                    |
| Settings dialog & diagnostics                              | Pass   | Opened `Capture settings`, enabled `Show diagnostics` and `Subject metering`, selected `Low light`, tapped `Done`. Top bar displayed `"Low light"`; overlay showed `session_bound ... field_condition=low_light field_output_format=raw_jpeg`.                                                  |
| Flash cycle                                                | Pass   | Tapped flash (`auto -> on -> off -> auto`); label returned to `"Flash auto"`.                                                                                                                                                                                                                   |
| Lens switch (back -> front -> back)                        | Pass   | `DiagnosticsOverlay` showed `camera_id=1 camera_position=front` (`bind_duration_ms=21`) and `camera_id=0 camera_position=back` (`bind_duration_ms=28`).                                                                                                                                         |
| Tap-to-focus & long-press subject metering                 | Pass   | Tapping preview emitted `focus_requested ... subject_metering=true` + `focus_completed owner=tap`; long-press swipe emitted `focus_completed owner=subject success=true reason=focused`.                                                                                                        |
| `DiagnosticsOverlay` overflow fix                          | Pass   | With 8 wrapped diagnostic lines (`y=388..1900`), `Switch camera` (`[74,2169][316,2222]`) and `Take photo` (`[440,2095][640,2295]`) remained pinned at the bottom without clipping.                                                                                                              |
| Field conditions (`Distant motion`, `Fine detail`)         | Pass   | `Distant motion` bound `capture_mode=zero_shutter_lag field_output_format=jpeg`; `Fine detail` bound `field_high_resolution_pool=true field_output_format=raw_jpeg field_jpeg_quality=100`.                                                                                                     |
| Capture under `Fine detail` (`RawJpegSettlement` fallback) | Pass   | Emulator virtual camera failed the DNG sidecar (`DngCreator`: `Missing metadata fields for tag CalibrationIlluminant1 (c65a)`, `whole_request=false`); `RawJpegSettlement` settled with `delivered_format=jpeg`, `raw_file_bytes=-1`, `1392 × 1856 · Max quality`, no crash or error banner.    |
| Save to MediaStore                                         | Pass   | Tapped `Save`; UI updated to `"Saved to Pictures/FeralCamera"` and `"Done"`. `Pictures/FeralCamera/FeralCamera_20261204_152415.jpg` (`59094` B) and MediaStore row (`_id=39`, `mime_type=image/jpeg`) verified.                                                                                 |
| Share sheet & return                                       | Pass   | Tapped `Share`; Android `"Sharing image"` chooser opened with thumbnail and targets (`Quick Share`, `Google`, `Print`, `Gemini`, `Drive`). `KEYCODE_BACK` returned to `ReviewScreen`; `Done` returned to `CameraScreen` and preserved cached JPEG (`5dafebe7-6f30-4930-9271-8c38a64296c8.jpg`). |
| Discard & cache cleanup                                    | Pass   | Captured second `Fine detail` photo (`59011` B), tapped `Discard`; returned to `CameraScreen` and the discarded JPEG was deleted from `cache/captures/`.                                                                                                                                        |
| `None` + Fast capture & front camera                       | Pass   | Set Field condition to `None`, toggled `Max detail` and `Motion priority` off (`motion_only` ZSL -> `neither` `minimize_latency`), flipped to front (`camera_id=1`), captured `1440 × 1920 · Fast capture` (`exif_orientation=8 axes_swapped=true`), discarded cleanly.                         |
| Process stability                                          | Pass   | Same PID (`10494`) from launch to end; `logcat -b crash` had zero crashes for `com.mmanning.feralcamera`.                                                                                                                                                                                       |

## Not checked

- **True RAW+DNG sidecar attachment (`DNG attached`) & `image/x-adobe-dng` MediaStore insert:** The `Pixel_7_-_37.0` emulator virtual camera fails `DngCreator` with `Missing metadata fields for tag CalibrationIlluminant1 (c65a)`, so only the JPEG-fallback branch of `RawJpegSettlement` ran here. Full DNG attachment requires physical Pixel hardware.
- **Two-finger pinch zoom (`pinch_ended` / `zoomLabel`):** Unrooted Play Store AVD denies `sendevent /dev/input/event2` (`Permission denied`), and `adb shell input` supports single-pointer events only.
- **Expo app regression drive:** Not run on this emulator session.

## Left on the emulator

- `/sdcard/Pictures/FeralCamera/FeralCamera_20261204_152415.jpg` (`59094` B, MediaStore `_id=39`).
- App cache `cache/captures/5dafebe7-6f30-4930-9271-8c38a64296c8.jpg` (retained by `Done`, swept after 24h) and two `0`-byte `CameraX*.dng` temp files in `cache/captures/raw/` from the failed emulator `DngCreator` attempts (also swept after 24h by `CaptureStorage.sweep`).
