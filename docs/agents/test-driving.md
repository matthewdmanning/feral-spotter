# Emulators and On-Device Testing

This is the authoritative document for **test drives** — testing app functionality using emulators or physical devices. This document does not address testing code, such as Jest.

## Documenting Test Drives

Reports must be filed under `docs/test-drives`. Any screen captures must be saved to `docs/test-drives/screen-captures`. Logs must be saved to a session unique file under `docs/test-drives/logs`. All files must follow project file format specifications.

## Before launching the app

1. Choose the [build type](builds.md#local-builds) and follow the
   [Firebase setup and connection checks](backend.md#test-drive-posture-emulator-by-default).
   Use the emulator suite for routine drives.
2. Start with fresh app data for onboarding, first-run permission prompts, or
   changed camera defaults. `npm run android` preserves app data, and saved
   settings take precedence over build defaults. To reset a disposable Android
   test installation, use `adb -s <serial> shell pm clear com.mmanning.feralspotter`.
   This erases that installation's local app data, including drafts.
3. For a USB-connected Android device that cannot reach Metro over LAN, run
   `adb -s <serial> reverse tcp:8081 tcp:8081` and open
   `http://localhost:8081` in the dev client. The backend guide lists the
   additional ports for Firebase.
4. Enable Firebase debug logging as described below. Use the
   [Android drive tools](../../emulator_tools/) to inspect the screen and
   interact with the app.

## Every emulator run

Check that PostHog analytics only fires with consent (unchecking analytics-consent must prevent `PostHogProvider` from mounting — no `posthog`/`[analytics]`/`captureEvent(`/`captureException(`/`fireAnalyticsEvent`). **Note the channel:** these calls surface in Metro's JSONL log (`.expo/dev/logs/start.log`, `metro:client_log` entries), not in `adb logcat` — `logcat` will show nothing even when the check is failing. Also check that GPS/location capture is actually firing (`startLocationCapture`/`[location]`/`FusedLocationProvider`/`GnssLocationProvider`/`LocationManagerService`/`watchPositionAsync`) — this one genuinely is in `logcat`, unfiltered (not pid-scoped — the location provider logs come from system processes, not the app's own pid). Write findings to a dated file in `docs/test-drives/run-notes/` (create the folder on first use). Every file written or updated during an emulator run — run-notes, punchlists, any other working doc — must record the git state it was tested against (`git rev-parse HEAD` + `git branch --show-current`) near the top.

## Permission and consent prompts

Follow the scenario's expected choice for each prompt. For a happy-path drive
on a test device or account, accept the app's consent steps and grant the
Android permissions needed by the scenario.

- Exercise the app's consent screens and Android's permission dialogs with
  [the drive tools](../../emulator_tools/) or touch input. Granting permissions
  through `adb shell pm grant` bypasses the dialogs.
- For analytics coverage, verify the absence of events before consent, then
  test opt-in or opt-out as the scenario requires.
- Ask the user when a prompt needs their credentials or a choice outside
  the test scenario.

## Organizations with a mocked API

There are two ways to drive Organizations without a deployed backend:

- **In-app mock:** answers from JSON inside the app. No backend at all.
- **Emulator seed:** the real Organizations API runs in the Firebase emulators
  over seeded data. Use it to see real server rules and refusals.

### In-app mock

A release build ignores the mock: the switch is checked together with
`__DEV__`.

1. Put these in `.env.local`:

   ```bash
   EXPO_PUBLIC_ORGANIZATIONS=true
   EXPO_PUBLIC_ORGANIZATIONS_MOCK=default
   ```

   The value names a scenario; `true` also means `default`. Use
   `EXPO_PUBLIC_AUTH_MOCK=true` too if the build has no Firebase sign-in. The
   mock needs a signed-in account, because the app sends a Bearer token.

2. Restart Metro: `EXPO_PUBLIC_*` values are read at bundle time. No native
   rebuild is needed.
3. Scenarios are the JSON files in
   `src/features/organizations/config/organizations-mock/`. Shipped ones:
   - `default`: two organizations, one active and one pending membership, and
     one shared Sighting with a comment and reactions.
   - `new-member`: the same organizations, with no memberships or shares.
   - `service-down`: every read fails with 503.
4. To add a scenario, add a JSON file there and register it in
   `config/organizationsMockScenarios.ts`. Metro bundles only static imports,
   so an unregistered file is not found. A test fails if a file is missing
   from the registry.
5. `"extends": "<name>"` starts from another scenario. Each top-level key you
   set replaces the inherited value whole. Unset keys default to empty.
6. To see an error state, map the action to an HTTP status under `failures`,
   for example `"failures": { "memberships": 503 }`. Action names are the
   `action` values the app sends, such as `catalog`, `list`, `grant` and
   `sharedSightings`.
7. Use `latencyMs` to hold loading states on screen. Use `0` for no delay.
8. To try joining, enter a code from `invites` on the Memberships screen.
   Each code maps to the membership card a join adds, as pending. Codes are
   32 letters, digits, `_` or `-`. `default` has one code per organization;
   use them in `new-member`, which starts with no memberships.

Writes (grants, revocations, joins, leaving, comments and reactions) change
only the in-memory copy. Each reload starts again from the file. The mock
checks no coverage or roster rules, so it cannot show those refusals unless
`failures` sets them. Joining does follow the server: a malformed code fails
with 400, an unknown code with 404, and a repeated join changes nothing.

### Emulator seed

1. Start the emulators: `npm run emulators`.
2. In a second shell, seed a scenario: `npm run organizations:seed -- default`.
   - It clears the Firestore and Auth emulators, then writes the scenario
     through the real server code.
   - It refuses any host that is not loopback.
   - It prints the sign-in accounts and the API URL.
3. Scenarios are the JSON files in
   `functions/src/organizations/emulator-seed/scenarios/` (`default`,
   `new-member`). `"extends"` works as in the in-app mock. A path to any
   `.json` file also works. No registry is needed.
4. Set the emulator variables from
   [the emulator table](backend.md#test-drive-posture-emulator-by-default),
   including `EXPO_PUBLIC_ORGANIZATIONS_API_URL`. Set
   `EXPO_PUBLIC_ORGANIZATIONS=true` and clear `EXPO_PUBLIC_ORGANIZATIONS_MOCK`
   and `EXPO_PUBLIC_AUTH_MOCK`.
5. Sign in as `me@example.test` with password `password`.
6. Seed again at any time to reset the data. Sign in again afterwards,
   because the seed clears the Auth emulator.

A seed account has the uid `seed-{key}`. Its Sightings are under
`submissions/seed-{key}/` in the Storage emulator.

## Before every physical-device/emulator run: enable Firebase debug logging

Native Firebase SDK logs (Storage, Auth) are silent by default — a failed
`putFile` can produce zero logcat output even when it never reached the
network. Set these before driving (resets on device reboot, not
persistent):

```
adb shell setprop log.tag.FirebaseStorage DEBUG
adb shell setprop log.tag.FirebaseAuth DEBUG
adb shell setprop log.tag.FirebaseApp DEBUG
```

## Device/environment notes (accumulated from test-drive sessions)

- Metro must run with `CI=1` on Windows dev machines — without it, Metro's
  file watcher can hang indefinitely on startup (reproduced 3x in one
  session, 2026-08-09, root cause unresolved). `CI=1` disables Fast
  Refresh, so code changes need a fresh `npm run android` / Metro restart
  to see, not a reload.
- Screen-state verification technique: `adb shell uiautomator dump` +
  `adb pull` (prefix with `MSYS_NO_PATHCONV=1` in git-bash, or
  `/sdcard/...` paths get mangled into Windows paths), parse
  `text="..."`/`content-desc="..."` attributes, tap the center of the
  nearest `bounds="[x1,y1][x2,y2]"`. Do **not** use `dumpsys activity`'s
  `mFocusedApp`/`topResumedActivity` to claim which _screen_ is showing —
  it only proves which native Activity has focus, and Expo/RN hosts every
  JS route in one Activity (confirmed the hard way: an agent misread this,
  closed [#66](https://github.com/matthewdmanning/feral-spotter/issues/66),
  had to reopen it).
- (Established 2026-08-09, Pixel 7 physical device, branch `main` @
  `780da4606c396fbdb5fbe7752c189a72aedbfe1a`.)
- Take a screenshot when the success criteria is itself visual appearance
  (not just "does this element exist / not crash"). Save to
  `docs/test-drives/screen-captures/`, filename
  `YYYY-MM-DD_appearance-question.png`.

## Android smoke suite with Maestro

Use a dedicated physical Android test device with USB debugging enabled,
its screen unlocked, and its language set to English. The flows clear
FeralSpotter's local data on every run, including drafts and sign-in state.

Install the [Maestro CLI](https://docs.maestro.dev/getting-started/installing-maestro)
separately from npm and put `maestro` and Android SDK Platform Tools on PATH.
Use Java 21 or newer for the Firebase emulators and install both sets of
npm dependencies with `npm ci` and `npm ci --prefix functions`. Follow
[backend setup](backend.md#test-drive-posture-emulator-by-default) for the
local Firebase project and Functions secrets. The runner reads the project
and bucket from the build's local `google-services.json`. If the local
`.firebaserc` has no Storage target for that project, map it using the
`project_info.storage_bucket` value.

```bash
npx firebase target:apply storage feral-uploads '<storage-bucket>'
```

Build and install the standalone Android release variant with the following
environment. Replace `<project-id>` with the project ID in
`google-services.json`. Apply the same values to any overlapping entries in
`.env.android.local`, which the Android launcher sources.

```bash
export EXPO_PUBLIC_USE_FIREBASE_EMULATOR=true
export EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=localhost
export EXPO_PUBLIC_UPLOAD_ADMISSION_URL='http://localhost:5001/<project-id>/us-central1/admitPhotoUpload'
export EXPO_PUBLIC_AUTH_MOCK=false
export EXPO_PUBLIC_UPLOADS_MOCK=false
npx expo prebuild --platform android
npm run android -- --variant release --no-bundler
```

Prebuild applies a loopback cleartext policy for the emulator-backed release
build. Run it again after changing the emulator flag. The build and tests
require no Metro server.

Run the Cat Form probe first on a new device or Android version. It captures
one photo, reaches Cat Form, checks for **Observed Cat**, taps **Save**,
accepts **Save anyway**, and checks that Cat List returns. This is the
device check for the hierarchy issue reported in #508.

```bash
npm run test:device -- cat-form
npm run test:device
```

The default `smoke` suite goes through fresh onboarding and submits the
captured photo and cat. The runner starts and stops the Firebase emulators,
creates the `adb reverse` tunnels, and seeds a new verified email account per
run. It checks that the Storage emulator has nonempty `metadata.json` and
`photo-0.jpg` files under the same Submission for that account. Stop any
existing Firebase emulators on these ports before running the suite. Set
`ANDROID_SERIAL` to the output of `adb devices` for the intended device when
more than one is connected.
