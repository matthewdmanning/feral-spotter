# Native camera app drive: Pixel 7

**Git state:** branch `claude/native-android-camera-app-0mse14`, HEAD `2d64bdd194ccdaecab9e17f5d4eda6c1f9398ac2`, plus uncommitted edits from a parallel session (`CameraScreen.kt` diagnostics overlay, `libs.versions.toml` Kotlin 2.4.20 and targetSdk 37, `app/build.gradle.kts`, `app/src/androidTest/`).
**Device:** Pixel 7 (`2A151FDH200HY4`), Android 17 (API 37).
**App:** `com.mmanning.feralcamera` debug. First half of the drive: APK installed 16:14 (fresh data). Second half: APK that the parallel session installed at 16:32 from the same working tree.
**Checklist:** PR #552 review checklist, sections 4 and 5.
**Not applicable:** Firebase, Metro and PostHog checks. The native camera app has none of them.

## Results

| Item                                                 | Result                              | Evidence                                                                                                                                                           |
| ---------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First launch asks for camera access                  | Pass                                | System prompt shown                                                                                                                                                |
| Denial shows the explanation and **Open settings**   | Pass                                | Shown after the first denial                                                                                                                                       |
| Grant in system settings is picked up on return      | Pass                                | Camera screen after Back, without a second tap                                                                                                                     |
| Flash default and cycle                              | Pass                                | `Flash auto` → on → off → auto                                                                                                                                     |
| Lens flip rebinds once each way                      | Pass                                | `session_bound bind_count=2` (front), `3` (back)                                                                                                                   |
| Settings rows reach 48 dp                            | Pass                                | Rows are 126 px at 2.625 px per dp                                                                                                                                 |
| Field condition labels and rebinds                   | Pass                                | `Low light`, `Distant motion`, `Fine detail`; `bind_count` 3 → 4 → 5 → 6; resolved `field_*` config listed                                                         |
| Tap-to-focus events                                  | Pass                                | `focus_requested accepted=true`, then `focus_completed success=false reason=not_focused`                                                                           |
| Long press, subject metering off                     | Pass                                | `subject_region_ignored subject_metering=false region_present=true`                                                                                                |
| **RAW+JPEG capture (Low light, Fine detail)**        | **Fail, P1: app crashes**           | See finding 1                                                                                                                                                      |
| JPEG capture and review                              | Pass                                | `2268 × 4032 · Fast capture`; Save full width; Share and Discard below                                                                                             |
| Save (API 29+)                                       | Pass                                | `FeralCamera_20261204_163718.jpg`, `Pictures/FeralCamera/`, `image/jpeg`, `is_pending=0`; button becomes **Done**                                                  |
| Share                                                | Pass (chooser only)                 | Chooser "Sharing image" opens; Back keeps the review state. Not sent to a target.                                                                                  |
| Done keeps the cached file                           | Pass                                | 5 JPEGs before and after                                                                                                                                           |
| Discard deletes the cached file                      | Pass                                | 6 → 5 JPEGs                                                                                                                                                        |
| Back on an unsaved photo keeps the file              | Pass                                | 6 JPEGs before and after                                                                                                                                           |
| Background releases the camera; resume reopens it    | Pass                                | `dumpsys media.camera`: client present → `[]` → present                                                                                                            |
| Pinch zoom and zoom label (user)                     | Pass                                | User: preview zooms, label shows                                                                                                                                   |
| Bar text legible over the preview (user)             | Pass                                | User: readable                                                                                                                                                     |
| **Tap while zoomed focuses under the finger (user)** | **Fail, needs a diagnostics check** | User: no refocus where tapped. No focus indicator exists, so the cause is not known.                                                                               |
| **Landscape photo (user)**                           | **Fail, pre-existing**              | User: image keeps the portrait orientation; UI stays portrait. Matches the review note that nothing sets `targetRotation`. EXIF not read: the photo was discarded. |
| Front camera saved image (user)                      | Product decision                    | User: saved image is mirrored compared to the preview                                                                                                              |

## Findings

1. **P1: every RAW+JPEG capture crashes the app (#554).** CameraX's DNG writer throws on its I/O thread, and the process dies. Both DNG files are left at 0 bytes. Reproduced in Fine detail (16:20), in Low light (16:36), and once during the parallel session's instrumentation run (16:32:55).

   ```
   FATAL EXCEPTION: CameraX-camerax_io_0
   java.lang.AssertionError: Height and width of image buffer did not match height and width of either the preCorrectionActiveArraySize or the pixelArraySize.
     at android.hardware.camera2.DngCreator.nativeWriteImage(Native Method)
     at androidx.camera.core.imagecapture.DngImage2Disk.writeImageToFile(DngImage2Disk.java:80)
     at androidx.camera.core.imagecapture.ProcessingNode.saveRawToDisk(ProcessingNode.java:309)
   ```

   Low light does not use the high-resolution pool, so the pool is not the cause. The core is shared, so the Expo app's Field conditions may crash the same way. Unverified: not driven in the Expo app.

2. **P2: with diagnostics on, the overlay blocks preview touches.** The overlay grows to y=2014 of 2400 and takes taps and long presses under it. The cause is `verticalScroll` on `DiagnosticsOverlay` in the uncommitted `CameraScreen.kt` change. A text-only overlay does not take touches.
3. **Process note.** After each crash, Android resumed the task behind the app (a personal app). Five taps of this drive landed there before the drive added a foreground check. The user was told. Later taps ran only after a check that Feral Camera was in front.

## Not driven

- RAW+JPEG review, DNG save and multi-item share: blocked by finding 1.
- Share to a real target (Gmail or Drive): outward action, not done.
- API 24–28 legacy save: no device.
- Discard disabled during a save: the save is too fast to time.
- Expo app regression drive (checklist section 10).
