---
title: iPhone capture settings, exposure and DNG
tags:
  - implementation
  - camera
---

# iPhone capture settings, exposure and DNG

**Scope:** feature
**Issues/spec:** #626
**Date:** 2026-12-27
**Branch/PR:** `dev/wizardly-keller-lnzuen`

## Scope

**In scope:**

- [x] `captureSettings` with each iPhone photo, including `exposure_time_us` and `iso`.
- [x] A DNG beside the JPEG (`rawUri`) where the iPhone offers Apple ProRAW.
- [x] Preferences names the file type an iPhone saves.
- [x] Checked for earlier iPhone work: no pushed branch has this code. An unpushed branch cannot be ruled out from here.

**Out of scope / not addressed:**

- Field conditions on iPhone. The issue leaves that as a separate decision.
- The device drive, and the iOS bundle identifier in `app.json`.

## Intent

**Purpose:** An iPhone photo said only what the app asked for. It now says how it was taken, in the same names and units as Android.

## Design decisions and reasoning

### ProRAW only, not Bayer RAW

- **Decision:** the DNG is Apple ProRAW. Where the camera lacks it, the JPEG is saved alone.
- **Reason:** Apple offers Bayer RAW only on single-lens cameras. The view prefers the triple and dual cameras, so Bayer would mean a different lens. On a single lens, Bayer would cost the JPEG its multi-frame processing. Both would change the capture defaults.
- **Effect:** iPhones without ProRAW save a JPEG only.
- **Source:** [WWDC21, Capture and process ProRAW images](https://developer.apple.com/videos/play/wwdc2021/10160/).

### Every capture asks for it

- **Decision:** iPhone has no modes, so each capture saves RAW+JPEG where it can. The exception is motion priority without max detail: that tuning uses `.speed`, which ProRAW does not accept.
- **Reason:** #626 asks for the DNG wherever the device supports it.
- **Cost:** each photo can add up to 64 MiB to storage and upload.

### DNG size

- **Decision:** a DNG of 64 MiB or more is made again with Apple's 8-bit lossy setting. If that is still too large, it is dropped and the JPEG is kept.
- **Reason:** the app and `storage.rules` refuse a DNG that large, and a refused DNG blocks its photo. A 48 MP ProRAW file may pass the limit.
- `raw_compression` records which one was kept.

### A failed DNG never costs the photo

- **Decision:** the JPEG decides the outcome, as on Android (`RawJpegSettlement.kt`). A lost DNG shows as `output_format` `raw_jpeg` with `delivered_format` `jpeg`.

### Setting names

- Shared with Android: `capture_tuning`, `flash_mode`, `camera_id`, `output_format`, `delivered_format`, `output_width`, `output_height`, `exposure_time_us`, `iso`.
- iPhone only: `quality_prioritization`, `raw_format`, `raw_compression`.
- `camera_id` is the camera type, such as the triple camera. It is not the hardware's unique id.

## What shipped

- `ios/CaptureExposure.swift`: EXIF values to settings. Same rules as `CaptureExposure.kt`.
- `ios/CapturedPhoto.swift`: one saved capture and its JavaScript result.
- `ios/NativePhotoCaptureDelegate.swift`: moved out of the view; now handles two files.
- `NativeIdentificationCameraView.swift`: turns ProRAW on before the session runs, builds the RAW+JPEG request, and reports `outputFormat` when ready.
- `capture_saved` diagnostics gain the format, DNG size, exposure time and ISO.
- `savedFileType.ts`, `useCameraModes.ts`, `usePreferences.ts`: the iPhone file type follows the camera's report.

## Tests

| Test file                                                            | What it verifies                                                             |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/features/camera-control/hooks/__tests__/useCameraModes.test.ts` | On iOS the file type follows the ready event, and RAW support is remembered. |

**Not tested:** the repository has no XCTest target, so the Swift has no committed test.

## Verification status

**Checked:**

- All Swift files in the module parse with Swift 6.1.2 on Linux.
- All but the Expo module file type-check against hand-written stubs of Apple's frameworks. This is not an Xcode build: a wrong stub would hide an error.
- A scratch run of the delegate passed: both files, an oversized DNG, a failed DNG, a failed JPEG, a stopped session, and files that arrive late.

**Unverified — needs test drive:**

- The Xcode build.
- `camera_exposure_time_us` and `camera_iso` against the photo's EXIF on a real iPhone.
- A DNG upload from a Pro iPhone, and a JPEG alone from another model.
- That JPEG quality, zero shutter lag and shot-to-shot time hold with ProRAW on.
- The size and memory cost of a 48 MP DNG.
