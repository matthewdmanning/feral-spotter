# Dev build flavor and dev Firebase project

**Scope:** feature (build config, Firebase setup guide)
**Issues/spec:** none; requested to separate dev and release env configs
**Date:** 2026-12-16
**Branch/PR:** `dev/epic-planck-gm2rbb`

## Scope

**In scope:**

- [x] `APP_VARIANT=dev` in `app.config.js`: own `android.package` (`.dev`), `google-services.dev.json`, URL scheme `feralspotter-dev`, `(dev)` launcher label, `extra.isDevFlavor`.
- [x] iOS dev flavor (added later, same day): bundle ID `.dev` and `GoogleService-Info.dev.plist`.
- [x] Setup steps for the dev Firebase project in `DEV_FIREBASE_SETUP.md` (repo root, for humans).
- [x] Flavor rules in `docs/agents/builds.md`.

**Out of scope / not addressed:**

- Creating the Firebase project. It needs a maintainer's Firebase login, which this session lacked. The steps are in `DEV_FIREBASE_SETUP.md`.
- An iOS release bundle identifier. `app.json` sets none; only the dev flavor derives one.
- A dev release workflow. Release builds still use the `production` environment.
- Reading `isDevFlavor` in app code.

## Tests

- `__tests__/appConfig.test.ts`: a dev build gets the `.dev` package, dev Firebase file, dev scheme and label. A non-dev build keeps the release values.

## Verification

- Ran: `jest __tests__/appConfig.test.ts` (5 pass), `prettier --check`.
- Not run: prebuild, Gradle, device. No dev Firebase file exists yet.
