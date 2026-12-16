# Dev Firebase project setup

Steps for a maintainer to set up the dev build flavor. The flavor uses its
own Firebase project, so dev data, users and uploads never mix with release
data. Do these once, by hand, with your own Firebase login.

Keep the dev project's ID, bucket and app IDs out of committed files. The
config files below are git-ignored.

## Create the project

1. Run `npx firebase login`, then `npx firebase projects:create` for the dev
   project. Link the same billing account as the release project (Functions
   need the Blaze plan).
2. Add an Android app with package `com.mmanning.feralspotter.dev`. Add the
   debug key's SHA-1 and SHA-256 (Google sign-in needs them). Download its
   config as `google-services.dev.json` into the repo root.
3. Add an iOS app with bundle ID `com.mmanning.feralspotter.dev`. Download its
   config as `GoogleService-Info.dev.plist` into the repo root.
4. Enable Auth providers (Google, email/password). Create the default Storage
   bucket and the Firestore database.

## Link the CLI

1. Add the alias in the local, ignored `.firebaserc`: run
   `npx firebase use --add` and name it `dev`. Keep `default` on the release
   project.
2. Map the Storage deploy target:
   `npx firebase target:apply storage feral-uploads <dev-bucket-name> --project dev`.
   `firebase.json` names the target `feral-uploads`. The mapping is stored in
   `.firebaserc`.
3. Create the secrets the Functions read, with dev values:
   `npx firebase functions:secrets:set UPLOAD_IDENTITY_KEY --project dev`.
   Put dev-only non-secret params in `functions/.env.dev`. The CLI loads it for
   `--project dev` on top of `functions/.env`.

## Deploy

Deploy Functions first, so `storage.rules` never needs a Function that is not
there yet:

```bash
npx firebase deploy --only functions --project dev
npx firebase deploy --only storage,firestore --project dev
```

Always pass `--project dev` (or run `npx firebase use dev`) before a deploy, so
a dev change cannot reach the release project.

## Wire the app settings

In the GitHub `development` environment, set the `EXPO_PUBLIC_*_URL` variables
and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the dev project's values. Pull them:

```bash
npm run env:pull -- development
```

Release builds keep using the `production` environment.

## Build the dev flavor

Set `APP_VARIANT=dev` in the shell that runs prebuild and the build:

```bash
APP_VARIANT=dev npx expo prebuild --clean --platform android
APP_VARIANT=dev npm run android -- --device <serial>
APP_VARIANT=dev npm run ios   # macOS only
```

On Windows PowerShell, set `$env:APP_VARIANT = 'dev'` first. Run
`npx expo prebuild --clean` again whenever you switch flavor. The generated
`android/` folder keeps the previous flavor's package and Firebase file.
