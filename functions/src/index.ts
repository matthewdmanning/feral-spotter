/**
 * Storage-side upkeep with no database: keeps the per-uid Submission cap
 * claim in step with the uid's metadata.json objects (#270), sweeps photos
 * that never got metadata (#293), sets the tester-allowlist claim (#267)
 * and syncs the email list. See docs/adr/0005-firebase-storage-for-uploads.md.
 *
 * Object path convention: submissions/{uid}/{submissionId}/{fileName} —
 * uid is the signed-in Firebase Auth uid directly (previously a salted
 * hash; dropped 2026-08-15, see storage.rules).
 */
import { getAuth } from 'firebase-admin/auth'
import { initializeApp } from 'firebase-admin/app'
import { getStorage } from 'firebase-admin/storage'
import { createEmailListProvider, DEFAULT_EMAIL_PROVIDER } from './email'
import { setEmailSubscription } from './email/setEmailSubscription'
import {
  RELEASE_BUCKET_NAME,
  MAX_SUBMISSIONS_PER_UID,
  METADATA_FILE_NAME,
  SUBMISSION_CAP_CLAIM,
  SUBMISSIONS_ROOT,
  parseSubmissionObject,
  submissionPrefix,
  userPrefix,
} from './submissionLayout'
import {
  handleAdmitPhotoUpload,
  releaseSubmittedGrant,
} from './uploads/admission'
import {
  createUploadAdmissionPorts,
  deleteLateErasedUpload,
  validateFinalizedUpload,
} from './uploads/adapters'
import { setGlobalOptions } from 'firebase-functions/v2'
import { defineSecret, defineString } from 'firebase-functions/params'
import { onCall, onRequest } from 'firebase-functions/v2/https'
import {
  createErasurePorts,
  createPostHogEraser,
  createUserDataDeletionPorts,
} from './erasure/adapters'
import { handleDeleteAccount } from './erasure/deleteAccount'
import { handleDeleteUserData } from './erasure/deleteUserData'
import pLimit from 'p-limit'
import { createDataExportPorts } from './export/adapters'
import { handleExportUserData } from './export/exportUserData'
import { createFirebaseExportLinkStore } from './export/exportLinkStore'
import { createUnlinkPorts } from './auth/adapters'
import { handleUnlinkSignInProvider } from './auth/unlinkSignInProvider'
import { handleConsentRecords } from './consent/consentRecords'
import { firestoreConsentDb } from './consent/firestoreConsentDb'
import { backupSubmission } from './backups/submissionBackup'
import { embedSubmissionPhotoMetadata } from './photoMetadata/embedPhotoMetadata'
import { createPostHogErrorReporter } from './errorReporting'
import { handlePlaceSearch } from './places/placeSearch'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import type { AuthBlockingEvent } from 'firebase-functions/v2/identity'
import { beforeUserSignedIn } from 'firebase-functions/v2/identity'
import {
  onObjectDeleted,
  onObjectFinalized,
} from 'firebase-functions/v2/storage'

initializeApp()

// Release stays in us-central1. A dev project sets FUNCTIONS_REGION in its env file.
setGlobalOptions({
  region: defineString('FUNCTIONS_REGION', { default: 'us-central1' }),
})

// The contract test pins RELEASE_BUCKET_NAME to the app's bucket (ADR-0005).
const BUCKET_NAME = process.env.GCS_BUCKET_NAME ?? RELEASE_BUCKET_NAME
const BACKUP_BUCKET = defineString('SUBMISSION_BACKUP_BUCKET', { default: '' })

// #293 ("no metadata ⇒ no photo"). A photo with no location, time or
// annotation is useless to the wider project, so if the metadata never
// arrived the image must go too.
//
// Retention window before an unsubmitted prefix is swept. 7 days: long
// enough that a user who abandons a draft on Monday and resumes midweek
// keeps their photos, short enough that abandoned uploads don't accumulate
// indefinitely. Product decision, 2026-08-24.
const SWEEP_RETENTION_DAYS = 7

// Sole parser for the tester allowlist. The client-side twin it used to
// mirror (src/features/draft-submission/lib/upload/allowlist.ts) was deleted in ed2cdb4.
function parseTesterAllowlist(raw: string | undefined): Set<string> {
  if (!raw) return new Set()
  return new Set(
    raw
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )
}

// #270, without Firestore: caps distinct Submissions per uid. The count is
// the uid's metadata.json objects in Storage, the same thing a Submission
// is. Rules cannot count objects, so this keeps an Auth custom claim in
// step with the count, and storage.rules refuses a new metadata.json
// while the claim is set. Recounted on every metadata.json write and
// delete, so it is idempotent under at-least-once delivery and clears
// itself once Submissions are deleted.
//
// Soft at the edge: a client's token carries the claim only after it
// refreshes (at most an hour). The 10-photo cap needs no such step: it is
// enforced by object name in storage.rules.
export { MAX_SUBMISSIONS_PER_UID, SUBMISSION_CAP_CLAIM }

export async function syncSubmissionCapClaim(uid: string): Promise<void> {
  const [files] = await getStorage()
    .bucket(BUCKET_NAME)
    .getFiles({
      prefix: userPrefix(uid),
      matchGlob: `**/${METADATA_FILE_NAME}`,
    })
  const capReached = files.length >= MAX_SUBMISSIONS_PER_UID

  const user = await getAuth().getUser(uid)
  const claims = user.customClaims ?? {}
  if (Boolean(claims[SUBMISSION_CAP_CLAIM]) === capReached) return
  await getAuth().setCustomUserClaims(uid, {
    ...claims,
    [SUBMISSION_CAP_CLAIM]: capReached,
  })
}

async function syncCapForObject(name: string): Promise<void> {
  const object = parseSubmissionObject(name)
  if (!object?.isMetadata) return
  try {
    await syncSubmissionCapClaim(object.uid)
  } catch (error) {
    // A deleted account has nothing left to cap.
    if ((error as { code?: string }).code === 'auth/user-not-found') return
    throw error
  }
}

export const onSubmissionSubmitted = onObjectFinalized(
  { bucket: BUCKET_NAME, retry: true },
  async ({ data }) => {
    if (await deleteLateErasedUpload(BUCKET_NAME, data.name, data.generation))
      return
    if (!(await validateFinalizedUpload(BUCKET_NAME, data))) return
    await syncCapForObject(data.name)
    // LOGIC-5: a sent Submission stops holding one of the open grants.
    const object = parseSubmissionObject(data.name)
    if (!object?.isMetadata) return
    try {
      await releaseSubmittedGrant(
        object.uid,
        object.submissionId,
        uploadAdmissionPorts,
      )
    } catch (error) {
      // A deleted account holds no claim to update.
      if ((error as { code?: string }).code === 'auth/user-not-found') return
      throw error
    }
  },
)

export const onSubmissionDeleted = onObjectDeleted(
  { bucket: BUCKET_NAME, retry: true },
  (event) => syncCapForObject(event.data.name),
)

// PostHog error tracking. The project token is public by design
// (docs/agents/secrets.md). Capture goes to the ingestion host, not to
// POSTHOG_API_HOST.
const POSTHOG_PROJECT_TOKEN = defineString('POSTHOG_PROJECT_TOKEN')
const POSTHOG_INGESTION_HOST = defineString('POSTHOG_INGESTION_HOST')
const reportError = createPostHogErrorReporter({
  get token() {
    return POSTHOG_PROJECT_TOKEN.value()
  },
  get host() {
    return POSTHOG_INGESTION_HOST.value()
  },
})

// #623: each photo file carries its own Sighting metadata. /tmp is memory,
// and a DNG can be 64 MiB, so one event at a time.
export const onSubmissionEmbedPhotoMetadata = onObjectFinalized(
  { bucket: BUCKET_NAME, memory: '1GiB', concurrency: 1, retry: true },
  async ({ data }) => {
    try {
      await embedSubmissionPhotoMetadata(BUCKET_NAME, data, reportError)
    } catch (error) {
      await reportError(error, { stage: 'embed' })
      throw error
    }
  },
)

export const onSubmissionBackup = onObjectFinalized(
  { bucket: BUCKET_NAME, memory: '1GiB', concurrency: 1, retry: true },
  async ({ data }) => {
    const backupBucket = BACKUP_BUCKET.value()
    if (backupBucket) await backupSubmission(BUCKET_NAME, backupBucket, data)
  },
)

// #267: sets the tester-allowlist custom claim
// (request.auth.token.allowedTester) on every sign-in. storage.rules does
// not check it yet: enforcement is deferred while it is dev friction, so
// any signed-in user can upload today. Runs on every sign-in (not just
// account creation) so a registered tester's claim is current once
// enforcement lands. Requires Identity Platform (Firebase console >
// Authentication > Settings); blocking functions don't run without it.
// Exported separately from the beforeUserSignedIn wrapper below: the SDK's
// BlockingFunction type is an Express (req, resp) handler, not something
// that takes an AuthBlockingEvent directly, so this is the piece tests can
// actually call.
export async function resolveTesterClaim(
  event: AuthBlockingEvent,
): Promise<void> {
  const email = event.data?.email?.toLowerCase()
  const allowlist = parseTesterAllowlist(process.env.TESTER_ALLOWLIST_EMAILS)
  const allowedTester = email != null && allowlist.has(email)

  const uid = event.data?.uid
  if (!uid) return
  if (event.data?.customClaims?.allowedTester === allowedTester) return

  // Merge into the current claims, not the event's snapshot: the snapshot
  // can predate a submissionCapReached write, and this write would drop it.
  // ponytail: read-then-write still races syncSubmissionCapClaim by
  // milliseconds; serialize claim writes if a lost claim is ever seen.
  const { customClaims } = await getAuth().getUser(uid)
  await getAuth().setCustomUserClaims(uid, {
    ...customClaims,
    allowedTester,
  })
}

export const gateTesterAllowlist = beforeUserSignedIn(resolveTesterClaim)

// #293: the server half of "no metadata ⇒ no photo".
//
// Photos upload fire-and-forget at capture (uploadNewPhoto → putFile), not
// at Submit, so every uploaded photo is already in
// submissions/{uid}/{submissionId}/ whether or not the user ever submits.
// Only Submit writes metadata.json. An abandoned or Reset draft therefore
// strands bare images with no location, time or per-image customMetadata.
//
// discardDraft() makes a best-effort client delete, but it cannot honor the
// policy alone: Reset while offline, a force-quit mid-draft, or a user who
// simply walks away never issues the delete — and those are exactly the
// drafts that strand photos. This sweep is the backstop.
//
// Runs under the Admin SDK, which bypasses Security Rules entirely, so it
// is unaffected by storage.rules' delete branch.
// The default 60 s would cut a large sweep off silently, and the next run
// would repeat the same listing. Listing is paged so the whole bucket's
// metadata is never held at once; deletes run a few at a time.
const SWEEP_PAGE_SIZE = 1000
const SWEEP_DELETE_CONCURRENCY = 10

export const sweepPhotosWithoutMetadata = onSchedule(
  {
    schedule: 'every 24 hours',
    timeZone: 'Etc/UTC',
    timeoutSeconds: 540,
    memory: '512MiB',
  },
  async () => {
    const bucket = getStorage().bucket(BUCKET_NAME)
    const cutoff = Date.now() - SWEEP_RETENTION_DAYS * 24 * 60 * 60 * 1000

    // Group by submissions/{uid}/{submissionId}/ prefix. A prefix is swept
    // only when it has no metadata.json AND every object in it predates the
    // cutoff — a prefix still being actively uploaded into must survive.
    const prefixes = new Map<
      string,
      { hasMetadata: boolean; newestMs: number; names: string[] }
    >()

    let pageToken: string | undefined
    do {
      const [files, nextQuery] = await bucket.getFiles({
        prefix: SUBMISSIONS_ROOT,
        autoPaginate: false,
        maxResults: SWEEP_PAGE_SIZE,
        pageToken,
      })
      pageToken = (nextQuery as { pageToken?: string } | undefined)?.pageToken
      for (const file of files) {
        const object = parseSubmissionObject(file.name)
        if (!object) continue
        const prefix = submissionPrefix(object.uid, object.submissionId)

        const entry = prefixes.get(prefix) ?? {
          hasMetadata: false,
          newestMs: 0,
          names: [],
        }
        if (object.isMetadata) entry.hasMetadata = true
        // updated/timeCreated are ISO strings on the metadata payload; a
        // missing value must not read as "ancient" and trigger a delete, so
        // it falls back to now.
        const updated = file.metadata?.updated ?? file.metadata?.timeCreated
        const updatedMs = updated ? Date.parse(String(updated)) : Date.now()
        entry.newestMs = Math.max(
          entry.newestMs,
          Number.isNaN(updatedMs) ? Date.now() : updatedMs,
        )
        entry.names.push(file.name)
        prefixes.set(prefix, entry)
      }
    } while (pageToken)

    const doomed: string[] = []
    for (const [prefix, entry] of prefixes) {
      if (entry.hasMetadata) continue
      if (entry.newestMs >= cutoff) continue
      doomed.push(...entry.names)
      console.log(
        `[sweep] deleting ${entry.names.length} object(s) under ${prefix} (no metadata.json, older than ${SWEEP_RETENTION_DAYS}d)`,
      )
    }

    const limit = pLimit(SWEEP_DELETE_CONCURRENCY)
    await Promise.all(
      doomed.map((name) =>
        limit(async () => {
          // One failure must not abandon the rest of the sweep.
          try {
            await bucket.file(name).delete()
          } catch (error) {
            console.error(`[sweep] failed to delete ${name}`, error)
          }
        }),
      ),
    )
  },
)

const EMAIL_PROVIDER = defineString('EMAIL_PROVIDER', {
  default: DEFAULT_EMAIL_PROVIDER,
})
// Empty until an email service provider is chosen.
const EMAIL_LIST_ID = defineString('EMAIL_LIST_ID', { default: '' })
const EMAIL_API_KEY = defineSecret('EMAIL_API_KEY')

// Opt-in/out for email updates. The mailing-list service's API key stays
// here; the app only sends its own Firebase ID token. See ADR-0007.
export const syncEmailSubscription = onRequest(
  { secrets: [EMAIL_API_KEY] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).end()
      return
    }
    try {
      const provider = createEmailListProvider(EMAIL_PROVIDER.value(), {
        apiKey: EMAIL_API_KEY.value(),
        listId: EMAIL_LIST_ID.value(),
      })
      const { status } = await setEmailSubscription(
        { authorization: req.header('authorization'), body: req.body },
        provider,
        (token) => getAuth().verifyIdToken(token),
      )
      res.status(status).end()
    } catch (error) {
      console.error('[email] subscription sync failed', error)
      res.status(502).end()
    }
  },
)

// #433: account deletion behind the app's deletion guard. PostHog's host
// and project come from deployment parameters; its personal API key is a
// secret. Called by Settings → Delete Account (src/workflows/account-deletion/).
// PostHog's private API host (us.posthog.com), not the app's ingestion
// host (us.i.posthog.com): the erasers call a personal-API-key endpoint.
const POSTHOG_API_HOST = defineString('POSTHOG_API_HOST')
const POSTHOG_PROJECT_ID = defineString('POSTHOG_PROJECT_ID')
const POSTHOG_PERSONAL_API_KEY = defineSecret('POSTHOG_PERSONAL_API_KEY')

export const deleteAccount = onCall(
  { secrets: [EMAIL_API_KEY, POSTHOG_PERSONAL_API_KEY] },
  (request) =>
    handleDeleteAccount(
      request,
      createErasurePorts({
        email: createEmailListProvider(EMAIL_PROVIDER.value(), {
          apiKey: EMAIL_API_KEY.value(),
          listId: EMAIL_LIST_ID.value(),
        }),
        analytics: createPostHogEraser({
          host: POSTHOG_API_HOST.value(),
          projectId: POSTHOG_PROJECT_ID.value(),
          personalApiKey: POSTHOG_PERSONAL_API_KEY.value(),
        }),
        bucket: BUCKET_NAME,
        backupBucket: BACKUP_BUCKET.value(),
      }),
    ),
)

// Settings → Download My Data (ADR-0011): a link to one JSON copy of the
// caller's account, consent records, Sighting metadata (photos listed, not
// sent) and organization records, kept a day. Read-only. Signing needs
// Service Account Token Creator on the Functions service account.
// The server outlasts the app's 60 s wait (EXPORT_USER_DATA_TIMEOUT_MS), so
// a large account's copy still finishes and the next tap links to it.
const EXPORT_USER_DATA_TIMEOUT_SECONDS = 180

export const exportUserData = onCall(
  { timeoutSeconds: EXPORT_USER_DATA_TIMEOUT_SECONDS },
  (request) =>
    handleExportUserData(
      request,
      createDataExportPorts({ bucket: BUCKET_NAME }),
      createFirebaseExportLinkStore({ bucket: BUCKET_NAME }),
    ),
)

// #537: delete the caller's Submissions, their backups and their PostHog
// person, and keep the account. Shares deleteAccount's PostHog parameters
// and secret. Called by Settings → Delete My Data
// (src/workflows/user-data-deletion/).
export const deleteUserData = onCall(
  { secrets: [POSTHOG_PERSONAL_API_KEY] },
  (request) =>
    handleDeleteUserData(
      request,
      createUserDataDeletionPorts({
        analytics: createPostHogEraser({
          host: POSTHOG_API_HOST.value(),
          projectId: POSTHOG_PROJECT_ID.value(),
          personalApiKey: POSTHOG_PERSONAL_API_KEY.value(),
        }),
        bucket: BUCKET_NAME,
        backupBucket: BACKUP_BUCKET.value(),
      }),
    ),
)

// #400: switch a provider account to email sign-in. The app adds the email
// fallback first; this unlinks the provider only when the account still has
// it, so the last sign-in method is never severed.
export const unlinkSignInProvider = onCall((request) =>
  handleUnlinkSignInProvider(request, createUnlinkPorts()),
)

// ADR-0009: proof of each consent choice, and the account's current choices
// for a new device. GET reads them; POST records one.
export const consentRecords = onRequest(async (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    const { status, body } = await handleConsentRecords(
      {
        method: req.method,
        authorization: req.header('authorization'),
        body: req.body,
      },
      firestoreConsentDb,
      (token) => getAuth().verifyIdToken(token, true),
    )
    if (body) res.status(status).json(body)
    else res.status(status).end()
  } catch (error) {
    console.error('[consent] records failed', error)
    res.status(502).end()
  }
})

// #486: the only issuer of upload grants. See uploads/admission.ts.
// HMAC key for the email-keyed person index: the ledger never stores an
// address. Rotating it splits every person from their history.
const UPLOAD_IDENTITY_KEY = defineSecret('UPLOAD_IDENTITY_KEY')
const uploadAdmissionPorts = createUploadAdmissionPorts(BUCKET_NAME, () =>
  UPLOAD_IDENTITY_KEY.value(),
)

export const admitPhotoUpload = onRequest(
  { secrets: [UPLOAD_IDENTITY_KEY] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).end()
      return
    }
    try {
      const { status, body } = await handleAdmitPhotoUpload(
        { authorization: req.header('authorization'), body: req.body },
        uploadAdmissionPorts,
      )
      if (body) res.status(status).json(body)
      else res.status(status).end()
    } catch (error) {
      console.error('[admission] failed', error)
      res.status(502).end()
    }
  },
)

// #612: the Map picker's place search. The Places key stays in Secret Manager;
// maxInstances bounds the spend alongside the API's own daily quotas.
const PLACES_API_KEY = defineSecret('PLACES_API_KEY')

export const searchPlaces = onCall(
  { secrets: [PLACES_API_KEY], maxInstances: 3 },
  (request) =>
    handlePlaceSearch(request, {
      apiKey: () => PLACES_API_KEY.value(),
      fetch,
    }),
)

export { organizationsApi } from './organizations/features'
