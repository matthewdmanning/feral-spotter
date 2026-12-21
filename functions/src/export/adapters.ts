/**
 * Admin SDK reads for `exportUserData`. Every read is scoped to the
 * caller's uid: their Storage folder, their consent document, and the
 * organization records whose owner or author is them.
 */

import { getAuth } from 'firebase-admin/auth'
import pLimit from 'p-limit'
import { getStorage } from 'firebase-admin/storage'
import { firestoreConsentDb } from '../consent/firestoreConsentDb'
import { db, readLedger } from '../organizations/store'
import { parseSubmissionObject, userPrefix } from '../submissionLayout'
import type { DataExportPorts, ExportedSubmission } from './exportUserData'

/** An unreadable time is left out, not allowed to fail the whole copy. */
const isoOrNull = (value: string | undefined | null): string | null => {
  const time = value ? new Date(value) : null
  return time && Number.isFinite(time.getTime()) ? time.toISOString() : null
}

/**
 * metadata.json reads run this many at a time: one at a time, an account
 * near the Submission cap could not finish inside the callable's limit.
 */
const METADATA_READ_CONCURRENCY = 10

async function exportSubmissions(
  bucket: string,
  uid: string,
): Promise<ExportedSubmission[]> {
  // userPrefix ends in '/': a bare prefix would also match longer uids.
  const [files] = await getStorage()
    .bucket(bucket)
    .getFiles({ prefix: userPrefix(uid) })
  const byId = new Map<string, ExportedSubmission>()
  const entry = (submissionId: string) => {
    let found = byId.get(submissionId)
    if (!found) {
      found = { submissionId, metadata: null, photos: [] }
      byId.set(submissionId, found)
    }
    return found
  }
  const metadataReads: (() => Promise<void>)[] = []
  for (const file of files) {
    const parsed = parseSubmissionObject(file.name)
    if (!parsed || parsed.uid !== uid) continue
    const submission = entry(parsed.submissionId)
    if (parsed.isMetadata) {
      metadataReads.push(async () => {
        const [contents] = await file.download()
        try {
          submission.metadata = JSON.parse(contents.toString('utf8'))
        } catch {
          submission.metadata = null
        }
      })
    } else {
      // Listed only: the image bytes stay in Storage.
      const size = Number(file.metadata.size)
      submission.photos.push({
        fileName: parsed.fileName,
        contentType: file.metadata.contentType ?? null,
        bytes: Number.isFinite(size) ? size : null,
        storedAt: isoOrNull(file.metadata.timeCreated),
      })
    }
  }
  const limit = pLimit(METADATA_READ_CONCURRENCY)
  await Promise.all(metadataReads.map((read) => limit(read)))
  return [...byId.values()]
}

const ownedBy = (collection: string, field: string, uid: string) =>
  db().collection(collection).where(field, '==', uid).get()

export function createDataExportPorts(config: {
  bucket: string
}): DataExportPorts {
  return {
    account: async (uid) => {
      const user = await getAuth().getUser(uid)
      return {
        uid: user.uid,
        email: user.email ?? null,
        emailVerified: user.emailVerified,
        displayName: user.displayName ?? null,
        signInMethods: user.providerData.map((p) => p.providerId),
        createdAt: isoOrNull(user.metadata.creationTime),
        lastSignInAt: isoOrNull(user.metadata.lastSignInTime),
      }
    },
    consent: async (uid) => {
      const [current, history] = await Promise.all([
        firestoreConsentDb.snapshot(uid),
        firestoreConsentDb.events(uid),
      ])
      return { current, history }
    },
    submissions: (uid) => exportSubmissions(config.bucket, uid),
    organizations: async (uid) => {
      const [memberships, ledger, comments, reactions] = await Promise.all([
        ownedBy('organizationMemberships', 'ownerUid', uid),
        readLedger(uid),
        ownedBy('pinComments', 'authorUid', uid),
        ownedBy('pinReactions', 'authorUid', uid),
      ])
      return {
        // ownerUid repeats the account; exit is a server retry checkpoint.
        memberships: memberships.docs.map((doc) => {
          const { ownerUid: _owner, exit: _exit, ...membership } = doc.data()
          return membership
        }),
        sharingPermissions: ledger.permissions,
        comments: comments.docs.map((doc) => ({
          organizationId: doc.get('organizationId'),
          pinId: doc.get('pinId'),
          body: doc.get('body'),
          createdAt: doc.get('createdAt'),
        })),
        reactions: reactions.docs.map((doc) => ({
          organizationId: doc.get('organizationId'),
          pinId: doc.get('pinId'),
          key: doc.get('key'),
        })),
      }
    },
  }
}
