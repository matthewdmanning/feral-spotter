/**
 * Production adapters for the erasure ports. Configuration comes from
 * deployment parameters, never from literals here.
 */

import { retireUploadIdentity } from '../uploads/adapters'
import { getAuth } from 'firebase-admin/auth'
import { getStorage } from 'firebase-admin/storage'
import { eraseOrganizationData } from '../organizations/store'
import { redactErasedAuthor } from '../organizations/interactions/store'
import { userPrefix } from '../submissionLayout'
import {
  eraseSubmissionBackups,
  purgeSubmissionBackups,
} from '../backups/submissionBackup'
import type { SightingDeletionPorts } from './deleteSightings'
import { retireConsentRecords } from '../consent/consentRecords'
import { firestoreConsentDb } from '../consent/firestoreConsentDb'
import type { EmailListProvider } from '../email/EmailListProvider'
import type {
  AccountStore,
  AnalyticsEraser,
  ErasurePorts,
  SubmissionStore,
} from './eraseAccount'

/**
 * PostHog "bulk delete persons" by distinct id, with events and
 * recordings. Answers 202 once the deletion is queued.
 */
export function createPostHogEraser(
  config: { host: string; projectId: string; personalApiKey: string },
  fetchImpl: typeof fetch = fetch,
): AnalyticsEraser {
  return {
    erasePerson: async (distinctId) => {
      const response = await fetchImpl(
        `${config.host}/api/projects/${config.projectId}/persons/bulk_delete`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.personalApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            distinct_ids: [distinctId],
            delete_events: true,
            delete_recordings: true,
          }),
        },
      )
      if (!response.ok) {
        throw new Error(`PostHog responded ${response.status}`)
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

/** Ports for `deleteSightings` (#537): the Storage deletes, account kept. */
export function createSightingDeletionPorts(
  bucket: string,
  backupBucket?: string,
): SightingDeletionPorts {
  return {
    deleteUserSubmissions:
      createStorageSubmissionStore(bucket).deleteUserSubmissions,
    purgeUserSubmissionBackups: async (uid, before) => {
      if (backupBucket) await purgeSubmissionBackups(backupBucket, uid, before)
    },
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
    analytics: config.analytics,
    submissions: createStorageSubmissionStore(
      config.bucket,
      config.backupBucket,
    ),
    consents: {
      retire: (uid) => retireConsentRecords(uid, firestoreConsentDb),
    },
    accounts: authAccountStore,
  }
}
