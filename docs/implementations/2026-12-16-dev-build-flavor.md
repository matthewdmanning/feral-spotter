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

## 2026-12-19 — extension

**Purpose:** one Functions codebase must deploy to the release and the dev project.
**Change:** `openFirestore()` in `functions/src/firestoreDb.ts` reads the `FIRESTORE_DATABASE_ID` param. The consent, organizations and submission backup modules use it. The `FUNCTIONS_REGION` param sets every function's region through `setGlobalOptions`. Both default to the release values. A maintainer then created the dev project and deployed `admitPhotoUpload`, Firestore rules and indexes, and Storage rules to it, so the "Creating the Firebase project" item above is done.

## 2026-12-20 — fix

**Purpose:** a dev flavor build signed in to the dev project but uploaded to the hard-coded release bucket, so its uploads would fail or reach release data.
**Change:** `firebaseUpload.ts` opens the dev project's default bucket when `IS_DEV_FLAVOR` is true (new constant from `extra.isDevFlavor`). Release builds still name the release bucket. The bucket constants are renamed `RELEASE_BUCKET_NAME` in the app and in `functions/`. `firebaseUpload.bucket.test.ts` covers both flavors.
