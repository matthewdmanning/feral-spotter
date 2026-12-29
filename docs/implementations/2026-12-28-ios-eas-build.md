# iOS build on EAS

**Scope:** tooling (build config)
**Issues/spec:** none; requested in session
**Date:** 2026-12-28
**Branch/PR:** `dev/brave-cannon-1xk7jp`

## What shipped

- `eas.json` with a `simulator` profile and an ad hoc `preview` profile.
- `app.json`: iOS bundle identifier `com.mmanning.feralspotter`, the same as the Android package.
- `app.config.js`: `ios.googleServicesFile` comes from `GOOGLE_SERVICE_INFO_PLIST`, else the git-ignored file in the repo root.
- `expo-build-properties` with static frameworks and `forceStaticLinking` for the three RNFB pods, as the RNFB 25.1.0 docs require.
- `plugins/withFirebaseIosInit.js`: adds `FirebaseApp.configure()` to `AppDelegate.swift`.

## Caught along the way

- The RNFB 25.1.0 plugin does not recognise the Expo SDK 58 `AppDelegate.swift`. It only warns and skips `FirebaseApp.configure()`. Later RNFB releases fix the anchor, but v27 also needs dynamic frameworks, so the plugin applies the same anchor here. The RNFB warning still prints.

## Tests

- `__tests__/appConfig.test.ts`: release iOS ID and Firebase file, dev flavor values, and the EAS file variable.

## Verification

- Ran on Linux: the app config tests, typecheck, lint, `expo prebuild --platform ios`, and `expo export --platform ios`.
- `pod install` resolved every pod with a stub `xcodebuild`, then stopped at an Expo script that needs a Mac.
- Not run: anything on a simulator or iPhone. **Needs test drive.**
- Still needed for sign-in and the `preview` profile: an iOS app in the Firebase project, and its plist.

## 2026-12-29 — extension

**Purpose:** run the first iOS build on EAS.
**Change:** linked the EAS project in `app.json`. The `simulator` profile built on the first try (build `1c44e341-a861-4c6a-b88d-1a10a509f1ed`), so the Swift modules compile. It carries a placeholder Firebase file for `demo-feral-spotter`, so sign-in cannot work. EAS CLI reads the plist locally too, so the file must also be in the repo root.
