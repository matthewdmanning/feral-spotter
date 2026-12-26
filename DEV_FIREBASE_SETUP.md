# Dev Firebase project setup

Steps for a maintainer to set up the dev build flavor. The flavor uses its
own Firebase project, so dev data, users and uploads never mix with release
data. Do these once, with your own Firebase login.

Keep the dev project's ID, bucket, database name and app IDs out of committed
files. The files below are git-ignored: `.firebaserc`, `firebase.dev.json`,
`functions/.env.*`, `google-services*.json` and `GoogleService-Info*.plist`.

In the commands below, replace these placeholders:

- `DEV_PROJECT_ID`: the dev Firebase project ID.
- `PROJECT_NUMBER`: the project number from `npx firebase projects:list`.
- `ANDROID_APP_ID` and `IOS_APP_ID`: the app IDs that `apps:create` prints.
- `DEV_BUCKET`: the default Storage bucket, `DEV_PROJECT_ID.firebasestorage.app`.
- `REGION`: the region for Functions, Firestore and the bucket. Use one region
  for all three.

## Create the project

1. Run `npx firebase login`, then `npx firebase projects:create DEV_PROJECT_ID`.
   Link the same billing account as the release project. Functions need the
   Blaze plan.
2. Grant the Cloud Build role to the default compute service account. A new
   project lacks it, and the first Functions build fails without it. Wait a
   minute for the grant to apply.

   ```powershell
   gcloud projects add-iam-policy-binding DEV_PROJECT_ID --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" --role="roles/cloudbuild.builds.builder"
   ```

3. Add the Android app:

   ```powershell
   npx firebase apps:create ANDROID "Feral Spotter Dev" --package-name com.mmanning.feralspotter.dev --project DEV_PROJECT_ID
   ```

4. Register the debug key's SHA-1 and SHA-256. Google sign-in needs them. Read
   them with `keytool` from a JDK:

   ```powershell
   keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android
   npx firebase apps:android:sha:create ANDROID_APP_ID SHA1_HASH --project DEV_PROJECT_ID
   npx firebase apps:android:sha:create ANDROID_APP_ID SHA256_HASH --project DEV_PROJECT_ID
   ```

5. Add the iOS app:

   ```powershell
   npx firebase apps:create IOS "Feral Spotter Dev" --bundle-id com.mmanning.feralspotter.dev --project DEV_PROJECT_ID
   ```

6. In the Firebase console, enable the Auth providers (Google and
   email/password). Create the default Storage bucket and the Firestore
   database. The database ID and the region can't change after you create
   them. Create the `(default)` database: uploads need it even when other
   data uses a named database. See
   [Firestore databases](docs/agents/backend.md#firestore-databases) and
   [Set the dev params](#set-the-dev-params).
7. Download the app config files after you enable Google sign-in. An earlier
   download lacks the OAuth clients.

   ```powershell
   npx firebase apps:sdkconfig ANDROID ANDROID_APP_ID --project DEV_PROJECT_ID --out google-services.dev.json
   npx firebase apps:sdkconfig IOS IOS_APP_ID --project DEV_PROJECT_ID --out GoogleService-Info.dev.plist
   ```

## Link the CLI

1. Add the `dev` alias to the local `.firebaserc`. Keep `default` on the
   release project, and switch back after this command:

   ```powershell
   npx firebase use DEV_PROJECT_ID --alias dev
   npx firebase use default
   ```

2. Map the Storage deploy target. `firebase.json` names the target
   `feral-uploads`. The mapping is stored in `.firebaserc`.

   ```powershell
   npx firebase target:apply storage feral-uploads DEV_BUCKET --project dev
   ```

3. Create the secrets that Functions read, with dev values.

   | Secret                     | Used by                                  | Dev value                                 |
   | -------------------------- | ---------------------------------------- | ----------------------------------------- |
   | `UPLOAD_IDENTITY_KEY`      | `admitPhotoUpload`                       | A random key. Generate it as shown below. |
   | `EMAIL_API_KEY`            | `syncEmailSubscription`, `deleteAccount` | A dev key from the email provider.        |
   | `POSTHOG_PERSONAL_API_KEY` | `deleteAccount`, `deleteUserData`        | A PostHog personal API key.               |
   | `PLACES_API_KEY`           | `searchPlaces`                           | A key limited to Places API (New).        |

   `UPLOAD_IDENTITY_KEY` is the HMAC key that maps a verified email to a
   person's upload ledger. Storage never holds the address. Use a separate dev
   key. Do not rotate it after the project holds data. A new key splits every
   person from their history.

   Generate the key and set the secret without printing the value:

   ```powershell
   $f = New-TemporaryFile; [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) | Set-Content $f -NoNewline; npx firebase functions:secrets:set UPLOAD_IDENTITY_KEY --data-file $f --project dev; Remove-Item $f
   ```

   Set the others with `npx firebase functions:secrets:set NAME --project dev`.
   A function whose secret is missing fails to deploy. Deploy single functions
   with `--only functions:NAME` until you have all four.

## Set the dev params

The CLI loads `functions/.env.DEV_PROJECT_ID` for `--project dev`, on top of
`functions/.env`. Use that name or `functions/.env.dev`, but not both. The CLI
rejects both files. The file is git-ignored.

| Param                      | Dev value       | Why                                                                       |
| -------------------------- | --------------- | ------------------------------------------------------------------------- |
| `GCS_BUCKET_NAME`          | `DEV_BUCKET`    | Without it, Functions use the release bucket.                             |
| `FUNCTIONS_REGION`         | `REGION`        | The default is `us-central1`.                                             |
| `FIRESTORE_DATABASE_ID`    | the database ID | Set it only for a named database. The default is `(default)`.             |
| `SUBMISSION_BACKUP_BUCKET` | empty (`NAME=`) | Leave it empty to turn off submission backups. The deploy needs the line. |

For a named Firestore database, `firebase.json` can't serve both projects.
Copy it to the git-ignored `firebase.dev.json`. Replace its `firestore` object
with an array that names the database:

```json
"firestore": [
  {
    "database": "DATABASE_ID",
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  }
]
```

## Deploy

Deploy Functions first, so `storage.rules` never needs a Function that is not
there yet:

```powershell
npx firebase deploy --only functions --project dev
npx firebase deploy --only storage --project dev
npx firebase deploy --only firestore --project dev
```

For a named database, add `--config firebase.dev.json` to the `firestore`
command.

Always pass `--project dev` (or run `npx firebase use dev`) before a deploy, so
a dev change cannot reach the release project.

The first Functions deploy in a region reports an error about a missing cleanup
policy. The functions are deployed. Set the policy once per region:

```powershell
npx firebase functions:artifacts:setpolicy --location REGION --force --project dev
```

`gateTesterAllowlist` needs Identity Platform. Enable it in the Firebase
console under Authentication > Settings before you deploy that function.

## Wire the app settings

In the GitHub `development` environment, set the `EXPO_PUBLIC_*_URL` variables
and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the dev project's values.

- The upload admission URL is the `Function URL (admitPhotoUpload(...))` line
  that the deploy prints.
- The web client ID is the `client_id` with `client_type` 3 in
  `google-services.dev.json`.

```powershell
gh variable set EXPO_PUBLIC_UPLOAD_ADMISSION_URL --env development --body FUNCTION_URL
gh variable set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --env development --body WEB_CLIENT_ID
```

The `POSTHOG_*` variables in that environment send events to the release
PostHog project until you change them. Pull the variables:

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
