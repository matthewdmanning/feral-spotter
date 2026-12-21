# Feral Camera RAW and landscape drive

- Git: `b346102c2435178657e6843c3bb0e8b6b367fe04` on `chore-merge-settings-ui-camera`, with uncommitted edits to `CameraSessionController.kt`, `FieldCaptureConfig.kt` and `FieldCaptureConfigTest.kt`
- Device: Pixel 7, Android 17
- App: `com.mmanning.feralcamera` 0.1.0, installed 2026-12-13 11:37 with `./gradlew :app:installDebug`
- Screen captures: `screen-captures/2026-12-13_feral-camera_*.png`

## Results

| Test                       | Result | Review label                             | Saved files                            |
| -------------------------- | ------ | ---------------------------------------- | -------------------------------------- |
| Low light, portrait        | Pass   | 3072 × 4080 · Max quality · DNG attached | `FeralCamera_20261213_115533` JPG, DNG |
| Fine detail, portrait      | Pass   | 3072 × 4080 · Max quality · DNG attached | `FeralCamera_20261213_115607` JPG, DNG |
| Fine detail, top edge left | Fail   | 3072 × 4080 · Max quality · DNG attached | `FeralCamera_20261213_120024` JPG, DNG |

No process crash. The crash buffer was empty after each capture.

## Findings

1. #554 is fixed on this build. Low light and Fine detail capture RAW+JPEG and save both files.
2. #567 is not fixed. The landscape JPEG is 4080 × 3072 with EXIF orientation 6, so viewers show it as portrait. The camera core still sets no target rotation. The top edge right direction was not driven.
