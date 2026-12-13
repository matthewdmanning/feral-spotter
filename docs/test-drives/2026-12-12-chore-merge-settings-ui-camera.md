# Feral Camera capture options drive

- Git: `b346102c2435178657e6843c3bb0e8b6b367fe04` on `chore-merge-settings-ui-camera`
- Device: Pixel 7, Android 17 (`CP3A.261005.002.A1`)
- App: `com.mmanning.feralcamera` 0.1.0, installed 2026-12-10 17:06. It was not rebuilt for this drive. Merge `73525c09` came after that install.
- Screen captures: `screen-captures/2026-12-12_feral-camera_*.png`

## Results (portrait)

| Option                              | Result | Review label                            |
| ----------------------------------- | ------ | --------------------------------------- |
| Flash auto, on, off                 | Pass   | 2268 × 4032 · Fast capture              |
| Field condition None                | Pass   | 2268 × 4032 · Fast capture              |
| Field condition Distant motion      | Pass   | 2268 × 4032 · Fast capture              |
| Field condition Low light           | Crash  | —                                       |
| Field condition Fine detail         | Crash  | —                                       |
| Low light, Max detail off           | Crash  | —                                       |
| Max detail on, Motion priority on   | Pass   | 2268 × 4032 · Fast capture              |
| Max detail off, Motion priority on  | Pass   | 2268 × 4032 · Fast capture              |
| Max detail off, Motion priority off | Pass   | 3072 × 4080 · Fast capture              |
| Max detail on, Motion priority off  | Pass   | 3072 × 4080 · Max quality               |
| Subject metering, press and hold    | Pass   | `focus_requested accepted=true`         |
| Show diagnostics                    | Pass   | Diagnostic lines show on the viewfinder |
| Front camera                        | Pass   | 2448 × 3264                             |
| Save                                | Pass   | File in `Pictures/FeralCamera`          |

## Results (landscape, top edge left)

The user held the phone. Android reported `mProposedRotation=ROTATION_90`.
Every option except Low light and Fine detail captured and saved.
Every saved file had portrait orientation: EXIF 6 (back camera), EXIF 8 (front camera).

## Findings

1. Low light and Fine detail crash the app on capture. Both write RAW+JPEG.
   `DngCreator.nativeWriteImage` throws `AssertionError: Height and width of image buffer did not match height and width of either the preCorrectionActiveArraySize or the pixelArraySize`, from `DngImage2Disk` on a CameraX executor thread.
   The JPEG-only fallback in `CameraSessionController.takeRawAndJpeg` never runs. Seven crashes on 2026-12-12; two came before this drive.
2. Landscape photos are saved with portrait orientation. The activity is locked to portrait (`AndroidManifest.xml`), and the camera core sets no target rotation.
3. With Motion priority on, Max detail has no effect on the capture.

Issues: finding 1 is #554 (commented). Finding 2 is #567.

Field condition, Subject metering and the camera choice reset to defaults after a crash and relaunch.
