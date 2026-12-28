/**
 * config/submissionLimits.ts
 * The Submission limits the app shares with storage.rules and functions/.
 * No imports, so the rules-lane contract test can load it in plain Node.
 * __tests__/rules/submissionLayout.contract.test.ts fails if these drift
 * from functions/src/submissionLayout.ts or from what storage.rules allows.
 */

/**
 * Maximum photos per Submission. storage.rules accepts only the names
 * photo-0 … photo-9, and usePhotoStore assigns each photo one of those
 * slots. Fixed, not env-overridable: rules cannot read app config.
 */
export const MAX_PHOTOS = 10

/**
 * Maximum Submissions per person, for life (#270, #486). A person is every
 * account with the same email. admitPhotoUpload enforces it; deleting
 * Submissions or the account refunds nothing. Documentation here; the
 * contract test keeps it equal to functions/.
 */
export const MAX_SUBMISSIONS_PER_UID = 250

/**
 * storage.rules refuses a photo, or its DNG, of this many bytes or more. The
 * app only explains the refusal; the contract test keeps both equal to
 * functions/. The DNG bound fits a lossless 48 MP iPhone ProRAW file, which
 * Apple puts at about 75 MB (support.apple.com/119916), with room to spare.
 */
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024
export const MAX_RAW_PHOTO_BYTES = 100 * 1024 * 1024

/**
 * The release project's Storage bucket, which release builds upload to
 * (ADR-0005). A dev flavor build uses its own Firebase project's default
 * bucket. functions/' storage triggers watch RELEASE_BUCKET_NAME in
 * functions/src/submissionLayout.ts; the contract test keeps the two equal.
 */
export const RELEASE_BUCKET_NAME =
  'project-e3d5659d-bc4f-438f-88c.firebasestorage.app'
