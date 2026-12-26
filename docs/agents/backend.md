# Backend / Firebase

Current state of this project's backend surface — Auth, Storage, uploads —
and which Firebase MCP resources and skills are approved to use. Ratified
design decisions live in `docs/adr/`; this file is the map to them plus the
bits not yet ratified.

Organization data and consent records use server-only Firestore (ADR-0008, ADR-0009). The full-size images uploaded with a Sighting, and their metadata (`metadata.json`), live in Cloud Storage. A Sighting without its full-size images is also kept in Firestore: `submissionBackupAccounts/{uid}/submissionBackups/{submissionId}` holds the `metadata.json` text and a pointer to a cropped cat thumbnail in the backup bucket. That copy exists only while `SUBMISSION_BACKUP_BUCKET` is set. Upload counts and limits retain their existing implementation.

## Current architecture

- **Auth**: Firebase Auth, Google + email/password live, Apple/Facebook
  version-gated off. See [ADR-0001](../adr/0001-firebase-auth-over-google-signin.md).
- **Photo uploads**: direct client upload via `@react-native-firebase/storage`
  to the project's default bucket (ADR-0005's 2026-10-04 amendment), path
  `submissions/{uid}/{submissionId}/{fileName}` (raw Firebase Auth uid, not
  a hash — see ADR-0005's 2026-08-16 amendment). See
  [ADR-0005](../adr/0005-firebase-storage-for-uploads.md).
- **Upload limits, no database for Submissions** (ADR-0005's 2026-11-03 amendment):
  - 10 photos per Submission: `storage.rules` accepts only the object
    names `photo-0` … `photo-9`; each photo's `upload_slot` names it. A
    slot holds one `photo-N.jpg` (any JPEG-family type, real type in
    `contentType`) and one `photo-N.dng` (#487).
  - Hard limits per person: every uid with the same verified email, through any
    sign-in method. They survive account erasure (#486, ADR-0005's
    2026-11-22 amendments):
    - 250 Submissions for life. Deleting refunds nothing.
    - 20 GiB / 5,000 live objects, summed over the person's uids.
  - Every client write (photos and `metadata.json`) needs an upload grant in
    Firestore `uploadGrants/{uid}`, which `storage.rules` read. Only the
    `admitPhotoUpload` function writes it, after counting the object. At most
    10 Submissions per uid hold one at once. The app needs
    `EXPO_PUBLIC_UPLOAD_ADMISSION_URL`.
  - The grant document lives in the `(default)` database. See
    [Firestore databases](#firestore-databases). Deploy `admitPhotoUpload`
    before `storage.rules`.
  - State: `upload-quota/persons/{personId}/ledger.json`, CAS-written.
    Pointers find the person by hashed uid and by an HMAC of the verified email
    (secret `UPLOAD_IDENTITY_KEY`). Erasure blocks new grants and preserves
    reservations for uploads still in flight. No address is stored.
  - `submissionCapReached` remains a soft per-uid claim check.
- **Final submission (cats + metadata)**: uploaded to Cloud Storage as
  `metadata.json` alongside the photos — see
  [ADR-0005](../adr/0005-firebase-storage-for-uploads.md). Not a database
  write. The client writes it to Storage, but only with an upload grant from
  `admitPhotoUpload`, like a photo.
- **Embedded Sighting metadata (#623)**: when `metadata.json` lands,
  `onSubmissionEmbedPhotoMetadata` writes each listed photo's Sighting data
  into its XMP with ExifTool (`exiftool-vendored`). JPEG and DNG are edited
  in place, not re-encoded. Photo EXIF is untouched.
  - Fields use the `XMP-feral` namespace in
    `functions/exiftool/photo-metadata.config`. Boxes go in `CatBoxes`
    exactly as uploaded, with their cat's fields, on the JPEG only. The
    training consumer converts them.
  - A rewrite keeps the photo's `contentType` and custom metadata and adds
    `embedded_metadata_generation`. A photo already at that generation is
    skipped. A photo that would reach its size cap stays as uploaded.
  - On Linux, `exiftool-vendored` needs `perl`.
  - Failures and skipped photos go to PostHog error tracking
    (`functions/src/errorReporting.ts`), with no user id. It needs the
    `POSTHOG_PROJECT_TOKEN` param.
  - Organization sharing and backup crops strip XMP, so shared copies carry
    none of it.
- **Rename migration (#623)**: `scripts/migrate-submission-source-fields.mjs`
  renames `location_type`/`time_type` to `location_source`/`time_source` in
  stored `metadata.json` files and Firestore submission backups. Dry run
  unless `--apply`. Deploy and build the Functions first: each rewritten
  `metadata.json` re-runs the finalize triggers, which embed and back up.
- **Switch to email sign-in (#400)**: a Google, Apple or Facebook account
  first adds a password for its own verified email, then the
  `unlinkSignInProvider` callable unlinks the provider. The callable enforces
  the rule that an account never loses its last sign-in method: it refuses
  `no-fallback` unless the server shows a `password` provider,
  `email-not-verified` unless the email is
  verified, and `requires-recent-login` after five minutes. A client can still
  call the SDK's `unlink()` itself; only a modified client can, and it can only
  strip its own account, so there is no server-side repair. See
  [ADR-0001](../adr/0001-firebase-auth-over-google-signin.md).
- **Download My Data** ([ADR-0011](../adr/0011-data-export-links.md)): the
  `exportUserData` callable stores one JSON copy of the token's account
  (Auth profile, consent snapshot and history, each Sighting's
  `metadata.json` with photos listed by name, type and size, organization
  records) at `exports/{uid}/{exportId}.json` and answers a V4 signed link.
  `dataExports/{uid}/exportLinks` records each copy, kept 24 hours. Each
  request in that day signs a fresh link to the same copy, lasting 12 hours
  or until the copy expires. Under an hour left, a new copy is built.
  Read-only; no recent sign-in needed. The app opens the link in the
  browser. Erasure deletes the copies and records.
  - Link lifetime: `signBlob` keys verify for 12 hours after signing, so a
    link never runs longer. The day comes from re-signing, not a longer
    link.
  - App timeout: the app gives up after 60 s, the callable's own limit.
    `EXPO_PUBLIC_EXPORT_USER_DATA_TIMEOUT_MS` overrides it; an invalid
    value falls back to 60 s. Raise the callable's `timeoutSeconds` with it.
  - Signing: the Functions service account needs Service Account Token
    Creator on itself (`signBlob`).
  - Expiry: TTL on `exportLinks.expireAt` (`firestore.indexes.json`) and
    `storage.lifecycle.json` (two days, so a copy outlives its last link),
    applied with
    `gcloud storage buckets update gs://<bucket> --lifecycle-file=storage.lifecycle.json`.
    That replaces the bucket's whole lifecycle config: merge first.
  - Emulator: signing fails there, so the adapter returns a download-token
    URL instead.
- **Tester allowlist**: `gateTesterAllowlist` (`beforeUserSignedIn`) sets an
  `allowedTester` claim at sign-in, from `TESTER_ALLOWLIST_EMAILS`.
  `storage.rules` does not check it yet (#267). `admitPhotoUpload` does: an
  account with the claim skips the verified-email check, and its unproven email
  does not join a person's limits. Without the deployed function and the env
  var there is no claim, so testers need a verified email.

## Firestore databases

- `(default)` is a literal database ID, parentheses included. Firestore
  gives it to a Standard edition database created without an ID. A chosen
  ID is 4–63 characters of `[a-z0-9-]`, so `default` names a different
  database. Source:
  <https://firebase.google.com/docs/firestore/manage-databases>.
- Any other database is a named database. SDKs open `(default)` unless given
  an ID. In Functions, `getFirestore()` with no argument opens it.
- Storage rules read only `(default)`. Source:
  <https://firebase.google.com/docs/storage/security/rules-conditions>.
  Every project needs a `(default)` database, even when its other data lives
  in a named one.
- Functions open the database the deployment targets with `openFirestore()`
  (`FIRESTORE_DATABASE_ID`). Documents that `storage.rules` read, such as
  `uploadGrants/{uid}`, use `openDefaultFirestore()`. Both live in
  `functions/src/firestoreDb.ts`. Do not call `getFirestore()` elsewhere.

## Live project can lag the repo

Rules and Functions reach the live project only by a manual
`firebase deploy`; no workflow deploys them. Before you trust a live drive,
compare the live state with the repo:

- `firebase functions:list` lists the deployed Functions.
- The Firebase Rules API (`firebaserules.googleapis.com/v1/projects/<project>/releases`)
  names the live Storage ruleset. Read it and compare it with `storage.rules`.

A repo rule that needs a deployed Function (for example the `uploadGrants`
claim from `admitPhotoUpload`) breaks every upload if the rule ships first.

### Public access for HTTP Functions

HTTP Functions check the Firebase ID token themselves, so Cloud Run must let
every caller through. Both projects sit under an organization policy that
refuses `allUsers`. Do not set `invoker: 'public'`: every deploy then fails at
"set invoker". Turn off the Cloud Run Invoker IAM check instead. The setting
survives later deploys.

1. Deploy a new `onRequest` Function. Its first deploy reports a failed
   "set invoker" step. The Function itself is deployed.
2. Run `gcloud run services update <service> --region <region> --project <project> --no-invoker-iam-check`.
   The service name is the Function name in lower case.
3. Send one unsigned `POST` to the Function URL. Stop when the result matches:
   - A 401 with no Cloud Run message comes from the Function. Access is correct.
   - "The request was not authorized to invoke this service" comes from Cloud
     Run. The IAM check is still on. Repeat step 2.

## Dev Firebase project

The dev build flavor uses a separate Firebase project. Never deploy to it
without `--project dev`. See [builds.md](builds.md#dev-flavor).

## Test-drive posture: emulator by default

Test drives run against the **Firebase Local Emulator Suite**, not live
Firebase. Live-project test-driving risks real user data and produces
infrastructure-level errors that have nothing to do with the code under
test — a 412 bucket-permission error once cost a session's debugging time
at the wrong layer. Ports come from `firebase.json` as-is (Auth `9099`,
Storage `9199`, Functions `5001`, Firestore `8080`). The emulators load
the repo's `storage.rules`, not the live ruleset; the two can differ (see
"Live project can lag the repo").

From the repo root, install the Functions dependencies with
`npm ci --prefix functions` after the root `npm ci`. Select the same Firebase
project as the app's native configuration. On a fresh checkout, run
`npx firebase login` and `npx firebase use --add`, then select that project
and give it the `default` alias in the local `.firebaserc`. Use that project
ID in the upload admission URL below. The launcher uses the active Firebase
project, so if you previously switched projects, select the app's project
again with `npx firebase use default`.

Start the suite with `npm run emulators`. It builds `functions/`, then starts
Auth, Storage and Functions. Check that the Functions startup log shows the
app's project in the `admitPhotoUpload` URL.

Functions params follow the Firebase standard:

- Non-secret params (`defineString`): `functions/.env`, committed. A dev
  project overrides them in a git-ignored `functions/.env.DEV_PROJECT_ID`,
  which the CLI loads for `--project dev`. These params change per project:
  - `GCS_BUCKET_NAME`: the Storage bucket. The default is the release bucket,
    so a dev project must set it.
  - `FUNCTIONS_REGION`: the region of every function. The default is
    `us-central1`.
  - `FIRESTORE_DATABASE_ID`: the Firestore database. The default is
    `(default)`. See [Firestore databases](#firestore-databases).
  - `SUBMISSION_BACKUP_BUCKET`: an empty value turns off submission backups.
    The CLI still needs the line in a non-interactive deploy.
- Secrets (`defineSecret`): Secret Manager. The emulator reads them there
  too, unless `functions/.secret.local` overrides them. For local uploads,
  set `UPLOAD_IDENTITY_KEY` in that file to a separate local value and keep
  it stable across emulator sessions that share data. Each project needs its
  own `UPLOAD_IDENTITY_KEY`, `EMAIL_API_KEY`, `POSTHOG_PERSONAL_API_KEY` and
  `PLACES_API_KEY` (place search, limited to Places API (New)).
  See [DEV_FIREBASE_SETUP.md](../../DEV_FIREBASE_SETUP.md).

Export these values in the shell that starts Expo. Shell values take
precedence over the GitHub values pulled into `.env.development.local`.

| Env var                              | Value                                                           | Notes                                                                                         |
| ------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_USE_FIREBASE_EMULATOR`  | `true`                                                          | Off by default, never inferred from `__DEV__`                                                 |
| `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` | `localhost` (default)                                           | Use `10.0.2.2` on an Android emulator; `localhost` + `adb reverse` on a physical device       |
| `EXPO_PUBLIC_UPLOAD_ADMISSION_URL`   | `http://<host>:5001/<project>/us-central1/admitPhotoUpload`     | Photo and metadata uploads need a grant (#486)                                                |
| `EXPO_PUBLIC_DELETE_ACCOUNT_URL`     | `http://<host>:5001/<project>/us-central1/deleteAccount`        | Optional. Unset hides account deletion in Settings (#433)                                     |
| `EXPO_PUBLIC_DELETE_USER_DATA_URL`   | `http://<host>:5001/<project>/us-central1/deleteUserData`       | Optional. Unset hides Delete My Data in Settings (#537)                                       |
| `EXPO_PUBLIC_EXPORT_USER_DATA_URL`   | `http://<host>:5001/<project>/us-central1/exportUserData`       | Optional. Unset hides Download My Data in Settings                                            |
| `EXPO_PUBLIC_CONSENT_RECORDS_URL`    | `http://<host>:5001/<project>/us-central1/consentRecords`       | Optional. Unset keeps consent and Tutorial status local (ADR-0009)                            |
| `EXPO_PUBLIC_UNLINK_PROVIDER_URL`    | `http://<host>:5001/<project>/us-central1/unlinkSignInProvider` | Optional. Unset hides switching to email sign-in in Settings (#400)                           |
| `EXPO_PUBLIC_ORGANIZATIONS_API_URL`  | `http://<host>:5001/<project>/us-central1/organizationsApi`     | Optional. Needs `EXPO_PUBLIC_ORGANIZATIONS=true`. Seed data with `npm run organizations:seed` |
| `EXPO_PUBLIC_PLACE_SEARCH_URL`       | `http://<host>:5001/<project>/us-central1/searchPlaces`         | Optional. Unset hides Map picker search. A real search calls Google and bills (#612)          |

On a physical Android device, tunnel the ports before you open the app:
`adb reverse tcp:9099 tcp:9099`, `adb reverse tcp:9199 tcp:9199` and
`adb reverse tcp:5001 tcp:5001`. The
tunnels are lost when the adb server restarts.

React Native Firebase changes `localhost` and `127.0.0.1` to `10.0.2.2` on
Android, unless `firebase.json` sets
`react-native.android_bypass_emulator_url_remap: true`. This repo sets it,
because `10.0.2.2` does not exist on a physical device. The SDK reads
`firebase.json` at build time, so rebuild the native app after you change it.
With the remap off, an Android emulator needs
`EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=10.0.2.2` set explicitly.

### Verify the connection before a drive

1. Clear `EXPO_PUBLIC_AUTH_MOCK` and `EXPO_PUBLIC_UPLOADS_MOCK` for an
   end-to-end emulator drive. Check the shell and Expo env files.
2. Confirm that Expo's `EXPO_PUBLIC_UPLOAD_ADMISSION_URL` uses the emulator host,
   port and project from the table above. Auth and Storage are routed by the
   emulator flag. Upload admission uses its own URL.
3. Look for `[firebase] mode: emulator` in the app log. That line reports Auth
   mode. The Auth and Storage clients log failed emulator probes asynchronously.
   Storage connects on first use.
4. Use an emulator account with a verified email address for upload coverage.
   Upload admission rejects accounts with unverified emails. Check the
   emulator for both a photo and `metadata.json` before marking a
   capture-to-submit run as passed.

### Mock flags for UI work

- `EXPO_PUBLIC_AUTH_MOCK=true` stubs sign-in in debug builds.
- `EXPO_PUBLIC_UPLOADS_MOCK=true` skips the `metadata.json` write, photo
  metadata updates, and photo deletion. Photo byte uploads still use
  Firebase Storage and request an admission grant.
- `EXPO_PUBLIC_ORGANIZATIONS_MOCK=<scenario>` answers Organizations requests
  from JSON in debug builds. See
  [the Organizations guide](test-driving.md#organizations-with-a-mocked-api).

Use the emulator path above to validate sign-in, photo uploads, and Storage
rules together.

## Where a Node-side Auth/Storage/Firestore test goes

Use the existing lane — don't invent a second one:
`@firebase/rules-unit-testing` + `jest.rules.config.js` (plain-Node
`testEnvironment`) + `__tests__/rules/`, run via `npm run test:rules`.
That lane never loads the React Native native module, which is why it can
talk to a real emulator.

The root `__mocks__/@react-native-firebase/{app,auth,storage}.js` stubs are
a **hard platform requirement**, not a design choice: under Jest's RN
preset there is no native module and no bridge, so there is nothing for an
emulator to stand behind. The emulator suite cannot and does not replace
them — do not delete them. Emulator mode is a full-app test-drive concern
only.

For test-drive _mechanics_ (device setup, logging channels, per-run
checks), see [test-driving.md](test-driving.md).

## Consent records (ADR-0009)

- `consentRecords` (`functions/src/consent/`): GET returns the caller's current choices and Tutorial status; POST records one choice, or saves the Tutorial status (`{ tutorialStatus }`). The uid comes from the ID token only.
- Firestore: `consentRecords/{uid}` (current), `consentRecords/{uid}/events` (append-only), `consentTombstones/{hash}` (erasure marker), and `consentTombstoneEvents/{hash}` (retained proof).
- Erasure shrinks records to a tombstone with no uid, email, platform or app version. Both collections use the `expireAt` TTL policies in `firestore.indexes.json`. Deploy the indexes with the function to enable expiration after three years.
- Client: `src/features/auth/lib/accountConsent.ts`. Emulator test: `functions/src/consent/emulator-tests/`.

## Organization Firestore boundary

Firestore stores organization data under ADR-0008. The authenticated Functions API is the only client entrypoint. Firestore Rules deny direct access, including membership/role writes. Server transactions enforce ownership, deletion guards, epochs, and idempotency; feature adapters supply member authorization.

Firestore joins the local Auth/Storage emulator lane on port 8080 (`npm run test:rules` starts all three). Use the configured local emulators for verification; an unavailable Firestore service returns a retryable error. Organization schema, indexes, and fresh setup instructions live in the implementation note and saved spec.

## Approved resources

MCP resources:

- `firebase://docs/`
- `firebase://guides/init/backend`
- `firebase://guides/init/auth`
- `firebase://guides/app_id`

For Storage/Auth work, the previously approved skills are listed below. Firestore schema, query, index, and Rules guidance is allowed for organization work under ADR-0008; Submission files and upload limits follow ADR-0005.

- `extension-to-functions-codebase`
- `firebase-ai-logic-basics`
- `firebase-app-hosting-basics`
- `firebase-auth-basics`
- `firebase-basics`
- `firebase-crashlytics`
- `firebase-data-connect`
- `firebase-hosting-basics`
- `firebase-remote-config-basics`
- `xcode-project-setup`

Firestore guidance applies to the organization backend.
