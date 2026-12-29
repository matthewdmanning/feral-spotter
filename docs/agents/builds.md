# Builds

For first-time setup, start with the [contributing guide](../../CONTRIBUTING.md).
For backend selection, see [backend.md](backend.md#test-drive-posture-emulator-by-default).
For device verification, use the [test-drive guide](test-driving.md).

## Local builds

| Build              | Command                                             | Metro |
| ------------------ | --------------------------------------------------- | ----- |
| Android debug      | `npm run android -- --device <serial>`              | Yes   |
| Android standalone | `npm run android -- --variant release --no-bundler` | No    |
| Android emulator   | `npm run android:emulator-build`                    | Yes   |
| Emulator, online   | `npm run android:emulator-build:online`             | Yes   |
| iOS debug (macOS)  | `npm run ios`                                       | Yes   |

Use Expo CLI for local builds. Run `npx expo prebuild --clean` when native
configuration or dependencies need to be regenerated. Keep persistent native
changes in the [native source or config plugins](native-code.md#1-where-native-code-lives).
See [device setup](test-driving.md#before-launching-the-app) for Metro access
over USB.

## Native camera app

`apps/feral-camera-android` is a separate Gradle project, not an Expo build.
It needs no Node, no prebuild and no `google-services.json`. Run these from
that folder, on JDK 17, with `ANDROID_HOME` (or `local.properties`) pointing
at an SDK that has platform 37:

| Task           | Command                                                    |
| -------------- | ---------------------------------------------------------- |
| Unit tests     | `./gradlew :core:testDebugUnitTest :app:testDebugUnitTest` |
| Debug APK      | `./gradlew :app:assembleDebug`                             |
| Install on USB | `./gradlew :app:installDebug`                              |

Its app ID is `com.mmanning.feralcamera`, so it installs beside the Expo app.
Its `gradle/libs.versions.toml` pins the Expo app's AGP, Kotlin, minSdk,
compileSdk and targetSdk, and the camera module's CameraX version, because both
builds compile the same camera core
([ADR 0010](../adr/0010-shared-android-camera-core.md)). After an Expo or React
Native upgrade, update that catalog to match. CI builds it in
`.github/workflows/standalone-camera-app.yml`.

## Emulator builds

Both emulator builds make a debug APK for an Android emulator. They build only
`x86_64` and compile and target Android 17 (API 37). All Expo Android builds
now pin `compileSdkVersion` and `targetSdkVersion` to 37 via
[withSdkVersion.js](../../plugins/withSdkVersion.js), and the emulator script
also passes the [API 37 init script](../../scripts/gradle/target-sdk-37.gradle).
Android 17 has no 32-bit `x86` system images. Both builds keep the app ID and
the debug signing key, so `adb install -r` keeps the app's saved state.

### Local emulator build

`npm run android:emulator-build` uses the `demo-feral-spotter` Firebase
project. A `demo-` project exists only in the Firebase emulators, so the build
cannot reach live Firebase.

1. Move any real `google-services.json` out of the repo root. The script
   stops if it finds one. It writes a placeholder when none exists.
2. Run `npm run android:emulator-build`. It runs `expo prebuild --clean`, then
   `assembleDebug`.
3. Start the emulators for the demo project:
   `npx firebase emulators:start --project demo-feral-spotter --only auth,storage,functions`.
4. Export the [emulator settings](backend.md#test-drive-posture-emulator-by-default)
   with host `10.0.2.2` and project `demo-feral-spotter`. Then run
   `npx expo start`.
5. Install `android/app/build/outputs/apk/debug/app-debug.apk` on an Android 17
   `x86_64` emulator.

### Online emulator build

`npm run android:emulator-build:online` uses live Firebase and every feature
the env values turn on. Consent and sign-in come from the app's saved state on
the emulator, so the build does not set them.

A debug build reads `EXPO_PUBLIC_*` values from Metro, not from the APK.
`npm run start:online-emulator` runs the settings check, then starts Metro
with `EXPO_PUBLIC_ALL_FEATURES=true`. That switch opens every gate in
[`FEATURE_FLAGS`](../../src/shared/config/constants.ts) except Apple and
Facebook sign-in, whose providers do not exist yet. A PostHog rollout cannot
close Organizations or pin interactions while it is on. Release builds ignore
it.

On an emulator, a debug build uses a fixed stub location, not the emulator's
GPS. See `src/core/location/liveFix.ts`.

1. Put the app's real `google-services.json` in the repo root. The script
   stops if the file is missing or is the demo placeholder.
2. Run `npm run env:pull -- development`. Then put `ANDROID_GEOLOCATOR` in
   `.env.development.local`. It is a GitHub secret, so the pull cannot fetch
   it. Later pulls keep it.
3. Run `npm run android:emulator-build:online`. The
   [settings check](../../scripts/check-online-env.mjs) lists unset feature
   settings. It stops when `EXPO_PUBLIC_USE_FIREBASE_EMULATOR`,
   `EXPO_PUBLIC_AUTH_MOCK` or `EXPO_PUBLIC_UPLOADS_MOCK` is `true`, or when a
   feature URL points at an emulator host.
4. Run `npm run start:online-emulator` from the same shell, so Metro reads
   the same values.
5. Install the APK with `adb install -r` to keep the app's saved state.

## iOS builds on EAS

[eas.json](../../eas.json) holds the EAS Build profiles. They build iOS in
Expo's cloud, so no Mac is needed.

| Profile     | Result                     | Apple credentials | EAS environment |
| ----------- | -------------------------- | ----------------- | --------------- |
| `simulator` | Standalone simulator app   | No                | `development`   |
| `preview`   | Ad hoc build for an iPhone | Yes               | `preview`       |

1. Sign in with `npx eas-cli@latest login`, or set `EXPO_TOKEN`.
2. Run `npx eas-cli@latest init` once. If it cannot save the project ID, copy
   the ID it prints to `extra.eas.projectId` in `app.json`.
3. Store the Firebase file as a secret file variable, because it is
   git-ignored. `app.config.js` reads the path from it. Keep a copy in the repo
   root too, because EAS CLI reads the file before it uploads.

   ```bash
   npx eas-cli@latest env:set preview --name GOOGLE_SERVICE_INFO_PLIST --type file --visibility secret --value ./GoogleService-Info.plist
   ```

4. Add the `EXPO_PUBLIC_*` and PostHog settings to the same EAS environment.
   EAS does not read GitHub variables or `.env.*.local` files.
5. Run `npx eas-cli@latest build --platform ios --profile <profile>`. The
   first `preview` build must be interactive, so EAS can create the Apple
   certificate and profile. Register the iPhone with
   `npx eas-cli@latest device:create` first.

## Dev flavor

`APP_VARIANT=dev` builds the app against a separate dev Firebase project. The
[Expo app config](../../app.config.js) changes four things:

| Value                | Release build               | Dev flavor                      |
| -------------------- | --------------------------- | ------------------------------- |
| `android.package`    | `com.mmanning.feralspotter` | `com.mmanning.feralspotter.dev` |
| Native Firebase file | `google-services.json`      | `google-services.dev.json`      |
| URL scheme           | `feralspotter`              | `feralspotter-dev`              |
| Launcher label       | `feral-spotter`             | `feral-spotter (dev)`           |

Uploads also change bucket. A release build names the release bucket
(`RELEASE_BUCKET_NAME`). A dev flavor build uses the default bucket from its
own Firebase file, so the dev project needs a default Storage bucket.

On iOS the dev flavor sets bundle identifier `com.mmanning.feralspotter.dev`
and reads `GoogleService-Info.dev.plist`. A release build uses
`com.mmanning.feralspotter` and `GoogleService-Info.plist`. Both files match
the ignore rule.

The dev build installs beside the release build. Both file names match the
`google-services*.json` ignore rule, so neither is committed. Do not commit the
dev project's ID, bucket or app IDs either ([secrets.md](secrets.md)).

Set `APP_VARIANT=dev` for prebuild and the build. Re-run
`npx expo prebuild --clean` after you switch flavor. Dev settings come from the
GitHub `development` environment; release builds use `production`.

The dev project's Functions, secrets and params, its Firestore config
(`firebase.dev.json`) and the GitHub variables it needs are in
[DEV_FIREBASE_SETUP.md](../../DEV_FIREBASE_SETUP.md). Those files are
git-ignored, like the Firebase app files above.

## Build settings and environment files

### Pull settings from GitHub

Install and authenticate the [GitHub CLI](https://cli.github.com/) and make sure
your account can list variables for the target environment in the repository.
From the repo root, after `npm ci`, run:

```bash
npm run env:pull -- development
npm run env:pull -- production
```

Pull only the mode you need. The optional second argument selects a GitHub
environment with a different name. The command rewrites `.env.<mode>.local`
with the environment's variables. It keeps the local lines for keys GitHub
did not send, such as secrets, and lists their names. Delete a kept key by
hand once GitHub drops it on purpose. Rerun the pull after settings change.
If Expo cannot read a value verbatim, the command reports its name and
preserves the existing file.

Prebuild stops when `ANDROID_GEOLOCATOR` is empty
([withRequiredMapsKey.js](../../plugins/withRequiredMapsKey.js)). Without
the key, the Map picker draws no tiles.

If you cannot list environment variables, ask a maintainer for the settings
needed by your build and put them in `.env.local`. See
[backend.md](backend.md#test-drive-posture-emulator-by-default) for local emulator
settings. Live uploads need `EXPO_PUBLIC_UPLOAD_ADMISSION_URL`. Live Google
sign-in needs the native Firebase configuration and
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. PostHog client settings are optional for
builds that do not test analytics. Use `.env.example` for their names.

### Precedence and CI

- Expo uses exported shell values first, then `.env.<mode>.local`, `.env.local`,
  `.env.<mode>`, and `.env` in that order. Debug bundles use `development`
  and standalone release bundles use `production`.
- Keep shared non-secret settings in GitHub environment variables. Use
  `.env.local` only for values that are the same in debug and release builds.
  Put values that differ in `.env.development.local` or
  `.env.production.local`. The mode file wins over `.env.local`, so keep each
  key in one file. If you
  are migrating from `.env.android.local`, move machine-local values to
  `.env.local`, and pull shared variables from GitHub. The Android command no longer loads
  `.env.android.local`.
- The Android release job selects the GitHub `production` environment.
  Selection gives the workflow access to its variables and secrets. Only values
  explicitly referenced in the [workflow](../../.github/workflows/release.yml)
  reach the build. Map new build settings there when release needs them.
  `EXPO_PUBLIC_UPLOAD_ADMISSION_URL`, `EXPO_PUBLIC_CONSENT_RECORDS_URL` and
  `EXPO_PUBLIC_DELETE_ACCOUNT_URL`, `EXPO_PUBLIC_DELETE_USER_DATA_URL`,
  `EXPO_PUBLIC_EXPORT_USER_DATA_URL`, `EXPO_PUBLIC_PRIVACY_POLICY_URL`,
  `EXPO_PUBLIC_DATA_POLICY_URL`, `EXPO_PUBLIC_PLACE_SEARCH_URL`
  and `EXPO_PUBLIC_UNLINK_PROVIDER_URL` are GitHub variables.
- `EXPO_PUBLIC_*` values are embedded in the bundle. Restart Metro after changing
  them for a debug drive. Rebuild standalone artifacts to update their bundle.
  See [secrets.md](secrets.md) for what can ship in the app or be committed.
- `EXPO_PUBLIC_CAMERA_FIELD_CONDITION` sets the camera mode strip's first-run
  default: `low_light`, `distant_motion`, `fine_detail` or `night`. Unset or
  unknown means Standard. It is a default only: the app never saves it as the
  user's choice, so a rebuilt test build picks up a new value until the user
  taps a chip (Standard included). Clear the app's data to reset a pick.
- App feature switches live in
  [`FEATURE_FLAGS`](../../src/shared/config/constants.ts). Some flags also
  read bundle-time environment values.

## Toolchain and troubleshooting

Use JDK 17 for Android Gradle, matching the release workflow. The Firebase
emulator launcher requires Java 21 or later. Set `RULES_TEST_JAVA_HOME` if
the launcher cannot find a suitable Java through `JAVA_HOME` or `PATH`.

The [Android config plugin](../../plugins/withPixel7Architecture.js) sets
`arm64-v8a` for direct Gradle builds. `expo run:android` can override that
default with the selected device's ABI, including `x86_64` for an emulator.
Keep the target connected while building. If installation fails with
`INSTALL_FAILED_NO_MATCHING_ABIS`, check `adb shell getprop ro.product.cpu.abi`
and rebuild for that target. The release workflow builds all four ABIs.

A full native build can need about 20 GB of free disk space. Check disk space
and system load if Kotlin daemons disappear or the system kills `clang`.
If VS Code imports the generated Android project and holds the Gradle cache,
set `java.import.gradle.enabled` to `false`.

Set the daemon JDK and optional worker cap in `~/.gradle/gradle.properties`
(or in `GRADLE_USER_HOME` if overridden). User-level keys take precedence over
project-level keys:

```properties
org.gradle.java.home=/path/to/jdk-17
org.gradle.workers.max=6
```

- `org.gradle.java.home` outranks the `JAVA_HOME` environment variable, so
  `PATH` and `JAVA_HOME` are free for a newer JDK and the build is unaffected.
  Confirm the daemon JDK with `./gradlew --version` from `android/`.
- `org.gradle.workers.max` caps concurrency. The default is the logical core
  count. Several CMake configure tasks at once starved the machine, the OS
  killed the Kotlin daemon, and it surfaced as `DaemonCrashedException` and
  `SocketException: Connection reset`. If that symptom returns, check this value
  and the system load — not `JAVA_HOME`.

`expo prebuild --clean` regenerates `android/gradle.properties`. Keep
machine-specific settings in the user-level file. For a project-wide setting,
use a `withGradleProperties` config plugin.

For a long build, redirect output to a log file and follow it from a second
terminal. Use `npm run clean-debug` to regenerate the Android project and see
filtered Gradle output from `assembleDebug`.

`npm run lint` keeps its results in `.expo/cache/eslint/`. ESLint stores a
result, errors included, and replays it until the file changes. The cache does
not track `node_modules`. An `import/no-unresolved` error stored while a
package was missing stays after you install that package. If lint reports an
unresolved import for a package that is installed, run
`npx expo lint --no-cache` once. That run also deletes the stale cache file.
Run lint normally first. Do not use `--no-cache` before an error appears.

## Release candidate and stable builds

The [release workflow](../../.github/workflows/release.yml) builds and publishes
Android artifacts when a GitHub Release is published with a SemVer tag.

```bash
gh release create v0.2.1-rc.1 --prerelease --generate-notes
gh release create v0.2.1 --generate-notes
```

The workflow and [Expo app config](../../app.config.js) derive release metadata from the tag and workflow run.

| Value            | Source                              | Example (`v0.2.1-rc.1`) |
| ---------------- | ----------------------------------- | ----------------------- |
| `versionName`    | Tag without `v` (`android.version`) | `0.2.1-rc.1`            |
| `versionCode`    | `github.run_number`                 | `41`                    |
| Expo `version`   | Tag without pre-release part        | `0.2.1`                 |
| `APP_VARIANT`    | `rc` when "pre-release" is set      | `rc`                    |
| RC test features | `EXPO_PUBLIC_EXPERIMENTAL_CAMERA`   | `true`                  |
| Launcher label   | `… (rc)` for a pre-release          | `feral-spotter (rc)`    |

The workflow stops when the tag and the "pre-release" setting disagree. It
builds a universal APK and an AAB for all four ABIs, prints the APK metadata
(`aapt dump badging`) in the job log, and attaches
`feral-spotter-<tag>.apk` and `feral-spotter-<tag>.aab` to the release.

Release candidates and stable builds share the application ID in
`google-services.json` and install over one another.

By default, a local build uses the latest reachable `v*` tag, or `0.0.0` if
there is none, and `versionCode` 1.

The build job has read-only repository access and follows the GitHub
environment's approval rules. A separate `publish` job attaches the artifacts
to the release.

To add a release candidate test feature, add its `EXPO_PUBLIC_*` name to the
workflow `env` with `${{ github.event.release.prerelease }}`, and read it in
`src/shared/config/constants.ts`. Artifacts are signed with the template debug
key until issue #330 adds a release keystore.

Sources: [GitHub deployments and environments](https://docs.github.com/actions/reference/workflows-and-actions/deployments-and-environments),
[gh variable](https://cli.github.com/manual/gh_variable_get),
[Expo environment variables](https://docs.expo.dev/guides/environment-variables/),
[Expo without EAS](https://docs.expo.dev/eas/environment-variables/without-eas/),
[Firebase security checklist](https://firebase.google.com/support/guides/security-checklist).
