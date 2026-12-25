/**
 * shared/config/constants.ts
 * App-wide constants and feature flags.
 * Zero React dependencies — safe to import anywhere.
 */

import Constants from 'expo-constants'
// The defining module, not the package index: the index loads the native view.
import {
  NATIVE_FIELD_CONDITIONS,
  type NativeFieldCondition,
} from '@/modules/native-identification-camera/src/types'

/** True in development or release candidate builds. Gates analytics events. */
export const IS_RELEASE_CANDIDATE: boolean =
  Boolean(Constants.expoConfig?.extra?.isReleaseCandidate) || __DEV__

/** True in a dev flavor build (`APP_VARIANT=dev`), which uses the dev Firebase project. */
export const IS_DEV_FLAVOR: boolean = Boolean(
  Constants.expoConfig?.extra?.isDevFlavor,
)

/**
 * Build-time feature flags, kept in source control. They do not depend on
 * analytics consent or the network, so every user gets the same value.
 * Off means the old behavior. To release a feature, set its flag to true
 * and ship a build. Remove the flag once the feature is stable.
 */
/**
 * Debug builds only: on when EXPO_PUBLIC_ALL_FEATURES is "true" at bundle
 * time, for the online emulator build (docs/agents/builds.md). It opens every
 * flag below whose feature needs no more setup, and a PostHog rollout cannot
 * close it. Apple and Facebook sign-in stay off until their providers exist.
 */
const ALL_FEATURES_OPEN: boolean =
  __DEV__ && process.env.EXPO_PUBLIC_ALL_FEATURES === 'true'

export const FEATURE_FLAGS = {
  /** True when ALL_FEATURES_OPEN opens every gate. Gates read it at run time. */
  allFeaturesOpen: ALL_FEATURES_OPEN,
  /** On in development, or when EXPO_PUBLIC_EXPERIMENTAL_CAMERA is "true" at bundle time. */
  experimentalCamera:
    __DEV__ || process.env.EXPO_PUBLIC_EXPERIMENTAL_CAMERA === 'true',
  googleSignIn: true,
  /** Off until the Firebase Console provider and Apple Services ID exist. */
  appleSignIn: false,
  /** Off until the Firebase Console provider and Facebook App ID exist. */
  facebookSignIn: false,
  /** Alpha milestone (docs/planning/2026-07-12-mvp-alpha-beta-roadmap.md, decision 10). On in development. */
  annotationTutorial: __DEV__,
  /** Off unless ALL_FEATURES_OPEN: hides the email opt-in step and the Settings toggle. */
  emailUpdates: ALL_FEATURES_OPEN,
  /**
   * Default: on only when EXPO_PUBLIC_ORGANIZATIONS is "true" at bundle time,
   * or with ALL_FEATURES_OPEN. With data and analytics consent the PostHog
   * rollout overrides it, either way, unless ALL_FEATURES_OPEN. Without
   * consent, or with no usable PostHog answer, this decides.
   */
  organizations:
    ALL_FEATURES_OPEN || process.env.EXPO_PUBLIC_ORGANIZATIONS === 'true',
  /**
   * Off until the Privacy Policy and Data Policy are published. On, Settings
   * links each policy whose URL is set.
   */
  publishedPolicies: false,
  /**
   * Off unless ALL_FEATURES_OPEN: address and place search in the Map picker
   * (#612). Also needs PLACE_SEARCH_URL and the data-collection disclosure.
   * Android only: Google forbids Places content with a non-Google map.
   */
  placeSearch: ALL_FEATURES_OPEN,
} as const

export type FeatureFlag = keyof typeof FEATURE_FLAGS

/** App version from Expo config, shown in Settings. */
export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0'

export const asFieldCondition = (
  value: string | undefined,
): NativeFieldCondition | null =>
  NATIVE_FIELD_CONDITIONS.find((condition) => condition === value) ?? null

/**
 * Android first-run default for the camera mode strip's field condition
 * (`low_light`, `distant_motion`, `fine_detail`, `night`). Set
 * EXPO_PUBLIC_CAMERA_FIELD_CONDITION as described in docs/agents/builds.md.
 * Unset or unknown means Standard (the regular capture tuning). The user's own
 * pick on the strip is stored and wins over this on later opens.
 */
export const CAMERA_FIELD_CONDITION: NativeFieldCondition | null =
  asFieldCondition(process.env.EXPO_PUBLIC_CAMERA_FIELD_CONDITION)

// Shared with storage.rules and functions/ (see config/submissionLimits.ts).
export {
  MAX_PHOTOS,
  MAX_SUBMISSIONS_PER_UID,
} from '@/src/shared/config/submissionLimits'

/**
 * Explicit opt-in tag for test-drive builds with no real Firebase project
 * access — short-circuits submission-metadata upload to a fake success
 * instead of hitting Cloud Storage. Set EXPO_PUBLIC_UPLOADS_MOCK=true (same
 * <AREA>_MOCK convention as EXPO_PUBLIC_AUTH_MOCK). Never on by default
 * (unlike the old __DEV__-based auto-mock) — production and normal dev
 * builds always hit the real backend. Scope matches the old mock exactly:
 * photo uploads (src/features/draft-submission/lib/upload/firebaseUpload.ts's uploadSubmissionPhoto)
 * were never mocked either, and still aren't — this only covers the final
 * metadata write, so it doesn't unblock a full offline test drive on its own.
 */
export const UPLOADS_MOCK: boolean =
  process.env.EXPO_PUBLIC_UPLOADS_MOCK === 'true'

/**
 * Opt-in tag to connect the real Firebase Auth + Storage instances to the
 * Local Emulator Suite (`firebase emulators:start`) instead of the live
 * project, for test-drives. Same <AREA>_MOCK convention as
 * EXPO_PUBLIC_AUTH_MOCK/EXPO_PUBLIC_UPLOADS_MOCK, but suite-wide rather than
 * per-area — Auth and Storage emulators are meant to be exercised together,
 * not independently. Never on by default.
 */
export const USE_FIREBASE_EMULATOR: boolean =
  process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR === 'true'

/**
 * Local Emulator Suite host, used only when USE_FIREBASE_EMULATOR is set.
 * Defaults to localhost (physical device via `adb reverse`, this project's
 * existing live-run convention). Override to 10.0.2.2 for the Android
 * Studio emulator, which can't resolve the host machine as localhost.
 */
export const FIREBASE_EMULATOR_HOST: string =
  process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST ?? 'localhost'

/** Local Emulator Suite ports — must match firebase.json's `emulators` block. */
export const AUTH_EMULATOR_PORT = 9099
export const STORAGE_EMULATOR_PORT = 9199

/**
 * URL of the `syncEmailSubscription` Cloud Function. Unset means email sync is
 * off and the opt-in stays a local flag. Kept in env, not source: it embeds the
 * Firebase project id (see docs/agents/secrets.md).
 */
export const EMAIL_SYNC_URL: string | undefined =
  process.env.EXPO_PUBLIC_EMAIL_SYNC_URL || undefined

/**
 * URL of the `admitPhotoUpload` Cloud Function (#486). storage.rules refuses
 * photo bytes without the upload grant it issues, so unset means photo
 * uploads fail. Kept in env: it embeds the Firebase project id.
 */
export const UPLOAD_ADMISSION_URL: string | undefined =
  process.env.EXPO_PUBLIC_UPLOAD_ADMISSION_URL || undefined

/**
 * URL of the `consentRecords` Cloud Function (ADR-0009). Unset means consent
 * choices stay on the device: no server proof, nothing restored on a new
 * device. Kept in env: it embeds the Firebase project id.
 */
export const CONSENT_RECORDS_URL: string | undefined =
  process.env.EXPO_PUBLIC_CONSENT_RECORDS_URL || undefined

/**
 * URL of the `deleteAccount` callable Cloud Function (#433). Unset hides
 * account deletion in Settings. Kept in env: it embeds the Firebase project id.
 */
export const DELETE_ACCOUNT_URL: string | undefined =
  process.env.EXPO_PUBLIC_DELETE_ACCOUNT_URL || undefined

/**
 * URL of the `deleteUserData` callable Cloud Function (#537). Unset hides
 * Delete My Data in Settings. Kept in env: it embeds the Firebase
 * project id.
 */
export const DELETE_USER_DATA_URL: string | undefined =
  process.env.EXPO_PUBLIC_DELETE_USER_DATA_URL || undefined

/**
 * URL of the `exportUserData` callable Cloud Function. Unset hides Download
 * My Data in Settings. Kept in env: it embeds the Firebase project id.
 */
export const EXPORT_USER_DATA_URL: string | undefined =
  process.env.EXPO_PUBLIC_EXPORT_USER_DATA_URL || undefined

/** Longest delay `setTimeout` keeps; a larger one fires at once. */
const MAX_TIMER_MS = 2_147_483_647

/** A whole number of milliseconds a timer can wait, or the fallback. */
export const asTimeoutMs = (
  value: string | undefined,
  fallback: number,
): number => {
  const ms = Number(value)
  return Number.isInteger(ms) && ms > 0 && ms <= MAX_TIMER_MS ? ms : fallback
}

/**
 * Download My Data gives up after this, so a stalled request frees the
 * button and can be tried again. Set EXPO_PUBLIC_EXPORT_USER_DATA_TIMEOUT_MS
 * to change it. Unset or invalid means 60 s. The callable runs up to 180 s
 * (functions/src/index.ts), so a copy the server finishes after the app
 * gives up is linked to on the next tap.
 */
export const EXPORT_USER_DATA_TIMEOUT_MS: number = asTimeoutMs(
  process.env.EXPO_PUBLIC_EXPORT_USER_DATA_TIMEOUT_MS,
  60_000,
)

/** Published Privacy Policy page. Not written yet; see `publishedPolicies`. */
export const PRIVACY_POLICY_URL: string | undefined =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || undefined

/** Published Data Policy page. Not written yet; see `publishedPolicies`. */
export const DATA_POLICY_URL: string | undefined =
  process.env.EXPO_PUBLIC_DATA_POLICY_URL || undefined

/**
 * URL of the `unlinkSignInProvider` callable Cloud Function (#400). Unset
 * hides "switch to email sign-in" in Settings. Kept in env: it embeds the
 * Firebase project id.
 */
export const UNLINK_PROVIDER_URL: string | undefined =
  process.env.EXPO_PUBLIC_UNLINK_PROVIDER_URL || undefined

/**
 * URL of the `searchPlaces` callable Cloud Function (#612). Unset hides the
 * Map picker's search. Kept in env: it embeds the Firebase project id.
 */
export const PLACE_SEARCH_URL: string | undefined =
  process.env.EXPO_PUBLIC_PLACE_SEARCH_URL || undefined

/** Typing pause before a search is sent; fewer keystrokes are billed (ms). */
export const PLACE_SEARCH_DEBOUNCE_MS = 400

/** Characters before a search is sent (Google suggests three or four). */
export const PLACE_SEARCH_MIN_CHARS = 3

/** A search request gives up after this (ms). */
export const PLACE_SEARCH_TIMEOUT_MS = 10 * 1000

/** Share of the Map picker the search and its results may take. */
export const PLACE_SEARCH_MAX_HEIGHT = '50%'

/** Autosave debounce for text inputs (ms). */
export const AUTOSAVE_TEXT_MS = 800

/** Autosave debounce for instant selections — segmented controls (ms). */
export const AUTOSAVE_INSTANT_MS = 400

/** A draft untouched for longer than this is stale: Home stops offering "Continue Observation" and the start-up check discards its photos (ms). */
export const SUBMISSION_STALE_MS = 48 * 60 * 60 * 1000

/** Delay before a failed queued Sighting is tried again: doubles up to max. */
export const SUBMITTED_RETRY = { baseMs: 30 * 1000, maxMs: 15 * 60 * 1000 }

/** Queued Sightings that may hold an open upload grant at once. One below the server's limit (MAX_GRANTED_SUBMISSIONS in functions/, 10), so the current draft can still upload. */
export const MAX_QUEUED_UPLOAD_GRANTS = 9

/** When this app process started. A draft last changed before it was restored from a previous session. */
export const APP_STARTED_AT = Date.now()

/** Gap between the screen's shorter edge and Home's circular entrypoint buttons, as a fraction of the shorter screen side. */
export const ENTRYPOINT_BUFFER_PERCENT = 0.2

/**
 * OS font scale at and above which a ButtonRow and the History cards stack
 * (useStackForFontScale). 1.3 is Android's "Large" step: from there, two
 * pill labels in a 360dp-wide dialog start to wrap.
 */
export const BUTTON_ROW_STACK_FONT_SCALE = 1.3

/**
 * Decimal places for an organization's coverage-center fallback location:
 * two places is about 1 km, enough to name an area without a precise point.
 */
export const COVERAGE_CENTER_FRACTION_DIGITS = 2

/**
 * Open organization views refresh this often, and a membership read stays
 * fresh this long: shared data changes on people's time, not by the second.
 */
export const ORGANIZATION_REFRESH_INTERVAL_MS = 30_000
/** An organization request gives up after this, so a stalled call can be retried. */
export const ORGANIZATION_REQUEST_TIMEOUT_MS = 15_000
/**
 * An email-list sync gives up after this. The syncs run one at a time, so
 * one stalled call would otherwise hold every later choice behind it.
 */
export const EMAIL_SYNC_TIMEOUT_MS = 15_000
/** A shared approximate area is a 0.01° grid cell; more places add nothing. */
export const APPROXIMATE_AREA_FRACTION_DIGITS = 2
/** Five places is about 1 m: the precision a phone fix actually has. */
export const PRECISE_LOCATION_FRACTION_DIGITS = 5
