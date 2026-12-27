---
status: implemented — issue #266 ("Connect to storage")
---

# Firebase Storage SDK for photo uploads, not the custom `upload+api.ts` route

Issue #10 built a validation-only Expo API route (`src/app/upload+api.ts`): the client
POSTs multipart form data, the route verifies a Google ID token against a tester
allowlist, validates MIME type/size (`src/features/draft-submission/lib/upload/fileValidation.ts`), enforces a
per-submission photo count cap, then writes to GCS via `@google-cloud/storage` with
Application Default Credentials. None of this is wired to a screen yet.

Decided 2026-08-13: switch to `@react-native-firebase/storage`'s `putFile`, uploading
directly from the client to the bucket, to get resumable uploads with built-in
pause/resume/retry — the custom route's one-shot multipart POST has no resilience
story for the spotty field network conditions this app runs in. This extends the
Firebase adoption started in [ADR-0001](0001-firebase-auth-over-google-signin.md)
(Auth) to Storage.

iOS is not blocked by this choice: `@react-native-firebase/storage` wraps the native
Firebase SDKs on both platforms (Android and the Firebase Apple/Swift SDK on iOS), so
it carries forward cleanly whenever ADR-0001's "Android-only for now" restriction
lifts.

## Resolved: target bucket

Corrected 2026-08-13 — `gs://feral-segmentor-alpha` (the MVP milestone description's
bucket name) is not the target; the real bucket is `gs://feral-spotter-image-uploads`.
Confirmed via `gcloud storage buckets list --project=project-e3d5659d-bc4f-438f-88c`:
it's already linked to this Firebase project, alongside the Firebase default bucket
(`project-e3d5659d-bc4f-438f-88c.firebasestorage.app`) and an unrelated
`feral-vision-smoke` bucket. Addressed as a non-default bucket:
`getStorage(getApp(), 'gs://feral-spotter-image-uploads')`. `upload+api.ts` and
`functions/src/index.ts` both default `GCS_BUCKET_NAME` to this value now.

## Resolved: photo-count enforcement moves to a Firestore counter

Storage Rules have no primitive for counting sibling objects under a prefix —
`resource` in a `write` rule is scoped to the single object at that same path, not a
folder listing, and `request.resource` describes only the incoming write. Confirmed
against current Firebase docs (`firebase.google.com/docs/storage/security/*`), not
assumed.

Design landed 2026-08-13, scoped **per submission** (matches `MAX_PHOTOS` in
`src/shared/config/constants.ts`, not a per-user lifetime total):

- **Object path**: `submissions/{uid}/{submissionId}/{fileName}` — `uid` is the
  signed-in Firebase Auth uid directly. See the 2026-08-16 amendment below;
  this superseded an interim hashed-path design that lived here 2026-08-13
  through 2026-08-16.
- **Counter**: Firestore doc `/submissions/{submissionId}`, field `photoCount`,
  maintained by `functions/src/index.ts`'s `onSubmissionPhotoUploaded` /
  `onSubmissionPhotoDeleted` Storage triggers (Admin SDK, bypasses rules — the
  recommended path over letting the client update the counter directly).
- **Gate**: `storage.rules` uses the cross-service `firestore.get()`/`firestore.exists()`
  functions (default Firestore database only, max 2 Firestore reads per rules
  evaluation) to check `photoCount < 10` before allowing a write. The
  `firestore.exists(...) == false` branch is required — without it the _first_ photo
  of a new submission is denied, since the counter doc doesn't exist until the
  Cloud Function creates it after that first write lands.
- **Known race**: the counter increments _after_ the object finalizes, not
  synchronously with the write. Two uploads issued close enough together can both
  read `photoCount` before either increment lands, both pass the rule, and leave the
  submission at 11 photos instead of 10. The hard synchronous gate the old
  `upload+api.ts` route had (`getFiles({ prefix })` counted at request time) doesn't
  carry over exactly — this trades a strict cap for resumable uploads.
- **Firestore access**: `firestore.rules` allows the owning user read-only access to
  their submission doc; all writes are `false` (Cloud-Function-only).

Tester allowlist enforcement is still open — not addressed by this change. Custom
claims or a Firestore-backed lookup would extend the same `firestore.get()` mechanism,
but that isn't designed here.

## Amendment 2026-08-16: dropped the uid hash, raw uid in the object path

The salted-hash scheme above (`uidHash = sha256(USER_ID_HASH_SALT + uid)`,
`ownerUidHash` field) is reverted. `storage.rules`, `firestore.rules`,
`firebaseUpload.ts`, and `functions/src/index.ts` all now use the raw
Firebase Auth `uid` directly — path segment `submissions/{uid}/...`,
Firestore field `ownerUid`.

Reasoning (Matthew, 2026-08-16): a Firebase Auth uid is already an opaque,
third-party-issued identifier, not PII on its own — hashing it added no
real privacy benefit over what Firebase Auth already provides. Having the
raw uid in the object path is also useful on its own: it lets a future
"delete my data" request locate a user's objects directly, without needing
to recompute the same salt+hash the client used.

This also incidentally resolves an unverified risk the original design
carried: whether the rules language's `hashing.sha256().toHexString()`
byte-for-byte matched `expo-crypto`'s `digestStringAsync` output was never
confirmed (the rules test suite couldn't run locally at the time — JDK 17
vs. firebase-tools' JDK 21 requirement). That's moot now; there's no
cross-language hash to agree on.

## Amendment 2026-08-24: no metadata, no photo

Policy, decided alongside [#292](https://github.com/matthewdmanning/feral-spotter/issues/292):
**a photo object with no submission metadata referencing it has no reason to
exist and is deleted.** A photo uploads as soon as it is captured, before the
user has committed to submitting anything, so an abandoned or Reset draft
leaves objects in the bucket that no `metadata.json` will ever point at. Those
are the orphans this closes.

Enforcement is two-layered, because neither layer alone is sufficient:

- **Scheduled server-side sweep** — the authority. Deletes photo objects with
  no referencing metadata after a grace period. It is the only layer that
  catches a client that was killed, went offline permanently, or was
  uninstalled mid-draft.
- **Client best-effort delete on teardown** — an optimisation, not a guarantee.
  It reclaims the common case immediately instead of waiting for the sweep.

Note that `storage.rules` denies client deletes today: on a delete
`request.resource` is null, so both `isValidMetadataWrite()` and
`isValidPhotoWrite()` error and the rule fails closed. The client layer
therefore needs an explicit delete rule before it can do anything at all.

Implementation is filed as
[#293](https://github.com/matthewdmanning/feral-spotter/issues/293); the draft
teardown seam this hangs off is
[ADR-0006](0006-submission-draft-boundary.md). This closes the residual gap
this ADR left open: the bucket has a defined lifetime rule for photo objects,
not just an upload path.

## Amendment 2026-10-04: the default bucket replaces `feral-spotter-image-uploads`

This supersedes "Resolved: target bucket" above. On 2026-08-17 the app moved
to the Firebase default bucket,
`gs://project-e3d5659d-bc4f-438f-88c.firebasestorage.app`. Uploads to
`feral-spotter-image-uploads` failed with a 412 error, because that imported
bucket never got the access grant for the Firebase Storage service agent. A
default bucket needs no grant. The local `.firebaserc` rules target moved with
it.

The Storage-trigger functions kept the old bucket as their `GCS_BUCKET_NAME`
default, so they never ran for real uploads, and the counters that
`storage.rules` reads were never written
([#396](https://github.com/matthewdmanning/feral-spotter/issues/396)). The
functions default, the rules tests and `backend.md` now name the default
bucket. `BUCKET_URL` in `src/features/draft-submission/lib/upload/firebaseUpload.ts` and `BUCKET_NAME` in
`functions/src/index.ts` must stay equal.

## Amendment 2026-11-02: the photo cap is soft; the counter is idempotent

The 10-photo cap is a soft limit. `photoCount` is written by an async trigger,
so uploads that land before the counter doc exists, or inside the trigger's
latency window, all see the old count. Rules cannot count siblings
synchronously, so this is accepted rather than fixed. The hard limit is on the
client: `MAX_PHOTOS` (fixed at 10, no env override) is enforced at the camera
shutter, the camera burst loop and the library picker.

The counter itself is now exact under at-least-once, out-of-order delivery.
Each photo object has a marker doc,
`submissions/{submissionId}/photos/{encodedObjectName}`, recording the counted
generation and a tombstone for a delete that arrives first. A duplicate event,
an overwrite (new-generation finalize plus old-generation delete) and a
delete-before-finalize each move the count once at most. The delete floors at
0 and skips a colliding uid (#268). Both triggers set `retry: true`, which is
safe only because they are idempotent.

Rules changes in the same pass:

- The metadata-only patch branch requires the same size, content type and
  `md5Hash`. Size alone let a same-size overwrite with any type through.
- A photo's `customMetadata.user_id`, when present, must equal the path uid.
- An existing `metadata.json` may be rewritten at the 250-Submission cap,
  because it was counted when it first landed.

The no-metadata sweep pages its listing (1,000 objects a page) and deletes ten
objects at a time, with a 540 s timeout and 512 MiB. A prefix is still judged
only after every page is read.

## Amendment 2026-11-03: no Firestore; limits move to object names and a claim

Supersedes "Resolved: photo-count enforcement moves to a Firestore counter"
and the counter half of the 2026-11-02 amendment. Owner decision: the
project does not use Firestore at all. `firestore.rules`, the Firestore
emulator and every Firestore read and write are removed.

- **10 photos per Submission, exact.** `storage.rules` accepts a photo only
  under the names `photo-0` … `photo-9` (with an image extension). A
  Submission folder therefore cannot hold an eleventh photo, with no counter
  and no latency window, so the burst gap of the 2026-11-02 amendment is
  closed. Each photo's `upload_slot` (assigned by `usePhotoStore`, fresh
  slots before freed ones) is its name. Overwriting a slot is allowed: it
  replaces a photo rather than adding one, and Submit's `customMetadata` patch
  is such an update.
- **250 Submissions per uid, soft.** On each `metadata.json` write or delete,
  `functions/` counts the uid's `metadata.json` objects in Storage and sets
  the Auth custom claim `submissionCapReached` to match, keeping the uid's
  other claims. `storage.rules` refuses a new `metadata.json` while the claim
  is set; an existing one may always be rewritten. A client sees the claim
  after its token refreshes (at most an hour).
- The #268 submissionId collision existed only in the Firestore counter,
  which was keyed by submissionId. Storage paths include the uid, so two
  uids can no longer collide.

Existing Firestore data in the deployed project (`submissions/*`,
`submissionCounts/*`) is no longer read or written. Deleting it, and the
Firestore database, is a console step.

## Considered Options

- **Keep the custom `upload+api.ts` route** — rejected: no resumable/retry story,
  which is the reason for this change.
- **Firebase Storage SDK, direct client upload** (chosen) — resumable, works
  offline-to-online, reuses the Auth investment from ADR-0001. Trade-off: allowlist
  and count-cap enforcement need to be re-homed (see above) before this can fully
  replace the route.

## Amendment 2026-11-03: one layout contract, pinned by a test

The Submission storage layout (folder, `photo-N` names, `metadata.json`,
the caps, the cap claim name) is defined once per codebase:
`src/features/draft-submission/lib/upload/submissionLayout.ts` with `src/shared/config/submissionLimits.ts`
for the app, and `functions/src/submissionLayout.ts` for functions/.
`__tests__/rules/submissionLayout.contract.test.ts` writes every path the
app can produce against `storage.rules` in the emulator, parses it with the
functions module, and checks the shared numbers agree. A change to one copy
that the others miss fails that test instead of reaching a device.
_2026-11-01: code paths updated for the feature-folder layout ([PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md)). Decision unchanged._

## Amendment 2026-11-09: organization data uses Firestore

Organization data uses Firestore. [ADR-0008](0008-firestore-for-organizations.md) governs directory records, membership, invites, permissions, and mutation receipts. Submission files, upload limits, and cap claims retain this ADR's existing design.

## Amendment 2026-11-16: RAW+JPEG delivery is one slotted pair

The field camera's `RAW+JPEG` result contains the JPEG used by the app and an
original DNG sidecar. When `SubmissionPhoto.raw_uri` is present, the client
uploads both bytes without transformation:

- JPEG: `photo-N.<jpeg-extension>` (the existing slot object).
- DNG: `photo-N.dng` (the same `N`, so it does not consume another photo slot).

The DNG write uses `image/x-adobe-dng` and is strictly bounded to less than
64 MiB. Existing JPEG-family objects remain below 20 MiB. The rules still
compare the owner uid directly and still cap a Submission at slots 0 through
9; a `photo-10.dng` or a DNG over the bound is denied.

Both objects carry reciprocal custom metadata: the JPEG has
`paired_dng_path`, and the DNG has `paired_jpeg_path`. The final
`metadata.json` keeps the existing `photo_paths` JPEG list and adds optional
`photo_pairs` entries with `{jpeg_path, dng_path}`. A JPEG-only photo emits no
pair entry. The pair is considered uploaded only after both transfers finish;
an old persisted `uploaded: true` JPEG with a local `raw_uri` is repaired on
the next upload sync and remains retryable if the DNG transfer fails.

The in-repo backend boundary is `functions/src/organizations/api.ts`, which
reads `metadata.json` for organization projections. It validates pair paths,
same-slot pairing, and duplicate pair entries but intentionally continues to
project only `photo_paths`; raw delivery to organizations is not authorized by
this change. The scheduled orphan sweep retains every object in a prefix once
that prefix has `metadata.json`, so a submitted DNG pair is kept. There is no
ML/denoising consumer in this repository; any downstream raw consumer must
read the documented `photo_pairs` manifest.

Cost sizing is bounded without assuming a live storage price: at most 10
photo slots per Submission, each with one JPEG under 20 MiB and, when present,
one DNG under 64 MiB, for a worst-case upload envelope below 840 MiB per
Submission (strict inequalities make the actual maximum one byte lower per
object). The existing 256 KiB metadata bound is unchanged.

## Amendment 2026-11-22: one JPEG-family name per slot; hard per-uid upload quota

Source: security audit of 2026-11-21, F-01/F-03
([#487](https://github.com/matthewdmanning/feral-spotter/issues/487),
[#486](https://github.com/matthewdmanning/feral-spotter/issues/486)).

**Naming (#487).** Every non-DNG photo is `photo-N.jpg`, whatever its format;
its real type is its `contentType` (`image/jpeg|png|heic|heif`). A slot holds
at most one `photo-N.jpg` and one `photo-N.dng`. `photoObjectPath` no longer
reads the photo URI. `isSubmissionPhotoFileName` accepts only `jpg|dng`;
readers (`readSubmission`) use `isStoredPhotoFileName`, which still accepts
pre-#487 names. Nothing downstream read the extension for type.

**Quota (#486).** Owner decision: release needs a hard per-uid quota; the
250-Submission cap stays soft. Limits: 20 GiB and 5,000 objects per uid,
over every object under `submissions/{uid}/` (orphans included) in the one
release bucket.

- New photo bytes need an **upload grant**: Auth claim
  `uploadGrants = { [submissionId]: { e: expiryMs, f: ['3.jpg', '3.dng'] } }`.
  `storage.rules` checks the token (`photo-` prefix dropped) and `e`.
  Without a grant, a client may only patch `customMetadata` (same size,
  `md5Hash`, `contentType`).
- `admitPhotoUpload` (Cloud Function, `functions/src/uploads/admission.ts`)
  is the only issuer. It reserves 20 MiB per JPEG and 64 MiB per DNG token,
  counts stored sizes (max of stored and reserved for a granted name), and
  refuses with 429 past either limit.
- Admissions serialize per uid through `upload-quota/{uid}/ledger.json`
  (server-only), written with `ifGenerationMatch`. The ledger is
  authoritative; a claim is always a copy of some ledger version, so every
  grant a token can carry is counted. A stale or lost claim only refuses an
  upload; the client re-admits once on `storage/unauthorized`.
- A grant is writable 30 min. Its reservation lasts 7 days more (a resumable
  session's lifetime), so a late-finishing upload was already counted.
- At most 3 open Submissions per uid hold grants, keeping the claim under
  Auth's 1000-byte limit.
- The app calls the endpoint at `EXPO_PUBLIC_UPLOAD_ADMISSION_URL`, then
  force-refreshes its ID token. Unset, photo uploads fail.
- Account erasure deletes the ledger with the uid's Submissions.

**metadata.json.** Also needs a grant (token `metadata.json`, reserves
256 KiB), asked for with `{ submissionId, metadata: true }`. The soft
250 cap claim still applies on top. The quota therefore covers every
client-written object.

**Verification.** The ledger adapter is tested against a fake bucket that
enforces `ifGenerationMatch`; the Storage emulator ignores it. An emulator
test (`functions/src/uploads/emulator-tests/`) runs a real ID token, the
real rules and the real handler end to end.

## Amendment 2026-11-22: upload limits belong to a person and survive erasure

Supersedes the per-uid ledger and "the 250-Submission cap stays soft" in the
amendment above. Owner decisions: erasing and recreating an account, or
adding a sign-in method with the same email, must not reset limits; the
Submission cap counts for life; bytes stay live usage; the email is kept
only as a keyed hash.

- **Person.** Every uid with the same verified, normalized email
  (trimmed, lower-case). A uid keeps the person it was first bound to, so
  an email change moves nothing. Admission reads the current Firebase Auth
  record and requires verification for accounts with an email. The app can
  send the verification link when the user tries to submit. An account
  without an email has its own ledger.
- **Index.** `upload-quota/uids/{sha256(uid)}.json` and
  `upload-quota/emails/{key}.json` point to the person. The UID pointer
  also records erasure, using generation preconditions to stop concurrent
  admissions. `key` = HMAC-SHA256(secret `UPLOAD_IDENTITY_KEY`, email). The
  ledger and index never store an address. Rotating the secret splits
  every person from their history.
- **Ledger.** `upload-quota/persons/{personId}/ledger.json`: `uids`,
  per-uid `grants`, `submissions` (`uid/submissionId`) and
  `retiredSubmissions`. CAS-written; admissions serialize per person.
- **Cap: 250 Submissions per person, for life, hard.** A metadata grant for
  a new Submission spends one; a resend of an admitted one does not.
  Deleting a Submission refunds nothing. Stored `metadata.json` objects
  the ledger never saw (pre-deploy) are counted at the next admission.
  The `submissionCapReached` claim stays as a soft per-uid check.
- **Bytes and objects: live, summed over the person's uids**, plus every
  open reservation, any uid's.
- **Erasure** starts by blocking new grants. Existing claims can outlive
  the Auth account, and resumable sessions can finish later, so their
  reservations remain in the ledger through expiry. When the user chooses
  to delete Sightings, their Submission IDs fold into `retiredSubmissions`.
  The Storage finalize handler deletes late uploads, and the next admission
  after the reservations and objects are gone drops that UID from the
  ledger. Kept Sightings stay stored and keep counting.
- **Residual.** A new email address is a new person; Submissions erased
  before their uid ever reached the admission endpoint are not counted.
- **Privacy.** The keyed email hash, a hashed UID erasure record, the
  person's other uids and a Submission count outlive erasure. The privacy
  notice should say so.

## Amendment 2026-12-24: upload grants move to Firestore; 10 open Submissions

Source: [#619](https://github.com/matthewdmanning/feral-spotter/issues/619).
Supersedes the `uploadGrants` claim, the 3-Submission bound and the token
refresh in the 2026-11-22 amendment. Partly reverses "no Firestore" (the
2026-11-03 amendment) for this one document. Owner decision: 3 open
Submissions is too few, and the claim's 1,000-byte limit held it there
(10 full grants measure 2,478 bytes).

- **Grant document.** `admitPhotoUpload` writes the uid's live grants to
  Firestore `uploadGrants/{uid}` as `{ grants }`, same shape as the claim.
  No live grant deletes the document. It is still a copy of a ledger
  version; the Storage ledger stays authoritative.
- **Rules.** `storage.rules` reads it with `firestore.get()`. Storage rules
  read only the `(default)` database (see
  [Firestore databases](../agents/backend.md#firestore-databases)) and at
  most two documents a request; every check reads this one. A missing
  document refuses the write.
  `firestore.rules` keep the document server-only.
- **Limit.** At most 10 open Submissions per uid (`MAX_GRANTED_SUBMISSIONS`).
  The app's queue holds back at 9 (ADR-0013).
- **No token refresh.** The app's held token already passes the rules.
- **Erasure** deletes the document after retiring the ledger, so the rules
  stop accepting writes at once. Reservations stay as before.
- **Deploy order.** The project needs a `(default)` database. Deploy
  `admitPhotoUpload` first, then `storage.rules`; the first rules deploy
  grants the cross-service role.
- **Residual.** Each rule check is a billed Firestore read. Existing
  `uploadGrants` claims stay on accounts (other claim writers keep them);
  no rule reads them.

## Amendment 2026-12-27: DNG bound is 100 MiB

Owner decision: the DNG bound fits the largest iPhone file. It rises from
64 MiB to 100 MiB, and replaces that number in the amendments above. Apple puts
a 48 MP ProRAW file at about 75 MB
([Apple Support](https://support.apple.com/119916)) and gives no maximum.

- `storage.rules` accepts a DNG under 100 MiB, and `admitPhotoUpload` reserves
  100 MiB per DNG token.
- The worst case per Submission rises from 840 MiB to 1,200 MiB.
- The quota per person stays at 20 GiB. That is 17 worst-case Submissions, down
  from 24. Ten open Submissions can reserve at most about 12 GiB.
- Deploy `functions/` before the Storage rules, and both before an app release.
