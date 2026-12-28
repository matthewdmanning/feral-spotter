---
topic: camera-file-type
status: active
last_reviewed: 2026-12-27
governs:
  - src/features/settings/config/savedFileType.ts
  - src/features/settings/hooks/usePreferences.ts
  - src/features/settings/screens/settings/PreferencesScreen.tsx
  - src/features/camera-control/hooks/useCameraModes.ts
  - src/features/camera-control/hooks/useRawJpegCheck.ts
  - src/features/camera-control/screens/camera/NativeCameraScreen.tsx
  - src/shared/hooks/useCameraCapabilityStore.ts
  - modules/native-identification-camera/android/core/src/main/java/feralspotter/camera/core/FieldCaptureDeviceReader.kt
  - modules/native-identification-camera/ios/NativeIdentificationCameraView.swift
---

# Camera File Type

## Context

- Low light and Fine detail ask for RAW+JPEG. The camera saves it only where the back camera's RAW stream offers a full sensor size. Every other mode, and every camera without RAW, saves JPEG.
- iPhone has no modes. Every capture saves RAW+JPEG where the camera offers Apple ProRAW, except with motion priority alone.
- The person could not see which they would get.

## Design Specifications

- Preferences, Photos card: a read-only **File Type** row (`FieldRow`) above the toggles. Its value is **JPEG** or **RAW + JPEG** (`cameraCopy.fileTypes`), for the camera mode chosen on the camera screen.
- Camera screen (Android): a small solid chip above the mode strip reads **Saves JPEG** or **Saves RAW + JPEG** (`cameraCopy.savesFileType`). It changes with the mode.
- Where the value comes from, in order:
  - The running camera session's `outputFormat`, when it ran for the chosen mode (a Night pick that ran as Low light counts).
  - Otherwise the chosen mode's rule (`savedFileType`) with the device's RAW support.
- RAW support (`useCameraCapabilityStore`):
  - Checked once per app start, at an idle moment, without opening the camera (`rawJpegSupported`, the same check the camera runs when it binds). A new start picks up an OS or camera update.
  - A RAW mode's live session overrides it, and a late startup answer never overwrites a live one.
  - Unknown (not yet checked, or a failed read) reads as JPEG. RAW is never promised before the camera confirms it.
- iPhone has no startup check. Preferences reads JPEG until the camera first opens and reports its `outputFormat`.

## Reason

- RAW files are large and only some phones make them. The person should know which file a capture keeps before taking it.

## Known gaps

- The native check is not compiled or driven on a device yet.
- On iPhone, a capture priority change shows in the File Type row only after the camera reopens.
- A stored Night pick on a phone without Night runs as Low light. Settings reads JPEG for it until the camera opens and reports.
