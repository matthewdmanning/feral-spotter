import { getStorage } from 'firebase-admin/storage'

/**
 * Use this function for the bucket Submissions live in: GCS_BUCKET_NAME where
 * a project names one, as uploads do, else the project's default bucket.
 */
export function submissionsBucket() {
  return getStorage().bucket(process.env.GCS_BUCKET_NAME || undefined)
}
