/**
 * Production adapters for the erasure ports. Configuration comes from
 * deployment parameters, never from literals here.
 */

import { fenceSubmissions, retireUploadIdentity } from '../uploads/adapters'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'
import { eraseOrganizationData } from '../organizations/store'
import { redactErasedAuthor } from '../organizations/interactions/store'
import { submissionPrefix, userPrefix } from '../submissionLayout'
import { validId } from '../organizations/domain'
import {
  eraseSubmissionBackups,
  purgeSubmissionBackups,
} from '../backups/submissionBackup'
import type { UserDataDeletionPorts } from './deleteUserData'
import { createFirebaseExportLinkStore } from '../export/exportLinkStore'
import { retireConsentRecords } from '../consent/consentRecords'
import { firestoreConsentDb } from '../consent/firestoreConsentDb'
import type { EmailListProvider } from '../email/EmailListProvider'
import type {
  AccountStore,
  AnalyticsEraser,
  ErasurePorts,
  SubmissionStore,
} from './eraseAccount'

/** PostHog's documented limit of distinct ids per bulk delete. */
const POSTHOG_BULK_DELETE_LIMIT = 1000

/**
 * PostHog "bulk delete persons" by distinct id, with events and
 * recordings. It answers 202 once the deletion is queued, and reports
 * per-person failures in the body's `deletion_errors` rather than in the
 * status: a non-empty list is a failure here, so the caller retries. It
 * deletes only events captured before the request.
 */
export function createPostHogEraser(
  config: { host: string; projectId: string; personalApiKey: string },
  fetchImpl: typeof fetch = fetch,
): AnalyticsEraser {
  const erase = async (distinctIds: string[]) => {
    const response = await fetchImpl(
      `${config.host}/api/projects/${config.projectId}/persons/bulk_delete`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.personalApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          distinct_ids: distinctIds,
          delete_events: true,
          delete_recordings: true,
        }),
      },
    )
    if (!response.ok) {
      throw new Error(`PostHog responded ${response.status}`)
    }
    const body = (await response.json().catch(() => null)) as {
      deletion_errors?: unknown
    } | null
    if (
      Array.isArray(body?.deletion_errors) &&
      body.deletion_errors.length > 0
    ) {
      throw new Error(
        `PostHog reported ${body.deletion_errors.length} deletion errors`,
      )
    }
  }
  return {
    erasePersons: async (distinctIds) => {
      for (let i = 0; i < distinctIds.length; i += POSTHOG_BULK_DELETE_LIMIT) {
        await erase(distinctIds.slice(i, i + POSTHOG_BULK_DELETE_LIMIT))
      }
    },
  }
}

export function createStorageSubmissionStore(
  bucket: string,
  backupBucket?: string,
): SubmissionStore {
  return {
    // userPrefix ends in '/': a bare prefix would also match every uid that
    // starts with the same characters.
    deleteUserSubmissions: (uid) =>
      getStorage()
        .bucket(bucket)
        .deleteFiles({ prefix: userPrefix(uid) }),
    deleteUserSubmissionBackups: async (uid) => {
      if (backupBucket) await eraseSubmissionBackups(backupBucket, uid)
    },
    retireUploadIdentity: (uid, sightingsDeleted) =>
      retireUploadIdentity(bucket, uid, sightingsDeleted),
    // Writes are blocked first, so no comment or reaction lands after the
    // redaction (LOGIC-6).
    deleteUserOrganizationPermissions: async (uid) => {
      await eraseOrganizationData(uid)
      await redactErasedAuthor(uid)
    },
  }
}

/**
 * Ports for `deleteUserData` (#537): the Storage deletes and the analytics
 * persons, account kept; the analytics epoch lives in the consent records
 * doc (ADR-0009). The analytics service comes from the caller, as in
 * `createErasurePorts`.
 */
export function createUserDataDeletionPorts(config: {
  analytics: AnalyticsEraser
  bucket: string
  backupBucket?: string
}): UserDataDeletionPorts {
  const { analytics, bucket, backupBucket } = config
  return {
    fenceSubmissions: (uid) => fenceSubmissions(bucket, uid),
    purgeUserSubmissionBackups: async (uid, submissionIds) => {
      if (backupBucket)
        await purgeSubmissionBackups(backupBucket, uid, submissionIds)
    },
    // Each fenced Submission folder only (its prefix ends in '/'), never the
    // whole uid folder: a Submission admitted after the fence must survive.
    deleteUserSubmissions: async (uid, submissionIds) => {
      for (const id of submissionIds.filter(validId))
        await getStorage()
          .bucket(bucket)
          .deleteFiles({ prefix: submissionPrefix(uid, id) })
    },
    exports: createFirebaseExportLinkStore({ bucket }),
    analytics,
    analyticsEpoch: (uid) => firestoreConsentDb.analyticsEpoch(uid),
    advanceAnalyticsEpoch: (uid, from) =>
      firestoreConsentDb.advanceAnalyticsEpoch(uid, from),
  }
}

export const authAccountStore: AccountStore = {
  deleteUser: async (uid) => {
    try {
      await getAuth().deleteUser(uid)
    } catch (error) {
      if ((error as { code?: string }).code === 'auth/user-not-found') return
      throw error
    }
  },
}

/**
 * Wires the Firebase-backed erasure ports. The outside services (email
 * list, analytics) come from the caller, so the `deleteAccount` callable
 * and the emulator test share every Firebase adapter.
 */
export function createErasurePorts(config: {
  email: EmailListProvider
  analytics: AnalyticsEraser
  bucket: string
  backupBucket?: string
}): ErasurePorts {
  return {
    email: config.email,
    exports: createFirebaseExportLinkStore({ bucket: config.bucket }),
    analytics: config.analytics,
    submissions: createStorageSubmissionStore(
      config.bucket,
      config.backupBucket,
    ),
    consents: {
      retire: (uid) => retireConsentRecords(uid, firestoreConsentDb),
      analyticsEpoch: (uid) => firestoreConsentDb.analyticsEpoch(uid),
    },
    accounts: authAccountStore,
  }
}
