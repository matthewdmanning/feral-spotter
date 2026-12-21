# Camera file type

**Scope:** feature (Settings and native camera screen)
**Issues/spec:** user request on PR 577; design in `docs/agents/ui-ux/current-state/camera-file-type.md`
**Date:** 2026-12-20
**Branch/PR:** `dev/modest-feynman-yoruyd`, PR 577

## Scope

**In scope:**

- [x] Preferences shows the file the chosen camera mode saves: JPEG or RAW + JPEG.
- [x] The camera screen shows the same, above the mode strip.
- [x] A startup check reads whether the back camera can save RAW+JPEG.

**Out of scope / not addressed:**

- A per-lens answer. The startup check reads the back camera; the front camera's live session still corrects the value when it runs a RAW mode.
- iOS RAW. iOS saves JPEG.

## Intent

**Purpose:** Low light and Fine detail save RAW+JPEG only on some phones. The person should know which file a capture keeps.

## Design decisions and reasoning

### Where the truth comes from

- **Decision:** a native check at each app start, corrected by each live RAW-mode session. Unknown reads as JPEG.
- **Reason:** the user asked for a startup check of the real ability to save RAW. The check reuses the bind-time rule (`FieldCondition.resolve`), so both agree. A live session is the final word.
- **Related decision:** [[agents/ui-ux/current-state/camera-file-type]]

### Not persisted

- **Decision:** `useCameraCapabilityStore` is in memory only.
- **Reason:** the check runs each start and takes milliseconds. A stored answer could go stale after an OS or camera update.

### Layering

- **Decision:** the rule lives in `features/settings/config/savedFileType.ts`, and the store lives in `shared/hooks`. The startup check runs in camera-control (`CameraCapabilityRuntime`, mounted in AppProviders).
- **Reason:** Settings (level 4) may not import camera-control (level 7).

## What shipped

- Native: `FieldCaptureDeviceReader.kt` holds `readFieldCaptureDevice`, moved out of `CameraSessionController`, and `RawJpegSupport.check`. The Expo module exposes `rawJpegSupported()`. The JS wrapper in `modules/native-identification-camera/index.ts` returns null where it cannot tell.
- `useRawJpegCheck` runs the check at an idle moment, on Android with the native camera.
- `useCameraModes` returns `fileType` and records RAW support from a RAW-mode ready event.
- Preferences: a File Type `FieldRow` in the Photos card. Camera: a "Saves …" chip above the mode strip.
- `useCameraModes` keeps the chosen-mode rule inline: calling `chosenFieldCondition` there made the React Compiler drop its callback memoization (lint `preserve-manual-memoization`).

## Tests

| Test file                                                                           | What it verifies                                                                                     |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/features/camera-control/hooks/__tests__/useCameraModes.test.ts`                | Rule before a session, the session's format after, RAW support learned, Night run as Low light, iOS. |
| `src/features/camera-control/hooks/__tests__/useRawJpegCheck.test.ts`               | The startup answer is stored; a live answer that came first is kept; iOS does not ask.               |
| `src/features/settings/screens/settings/__tests__/settingsPages.saveScope.test.tsx` | Preferences names JPEG until RAW is confirmed, then RAW + JPEG, and follows a mode change.           |

## Verification

- `npm run typecheck` and eslint: clean. Jest: 188 suites, all pass.
- The Kotlin is not compiled here. CI `android-unit` is its first check. No device drive.
