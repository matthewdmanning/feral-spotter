/**
 * Firebase adapter for `ExportLinkStore` (ADR-0010): the copy in Cloud
 * Storage under `exports/{uid}/`, one Firestore record per link under
 * `dataExports/{uid}/exportLinks`, and a V4 signed URL. Clients reach neither:
 * storage.rules and firestore.rules deny them.
 */

import { randomUUID } from 'node:crypto'
import { Timestamp } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { db } from '../organizations/store'
import {
  EXPORT_LINK_MIN_REMAINING_MS,
  EXPORT_LINK_TTL_MS,
  exportFileName,
  type ExportLinkStore,
} from './exportLinks'

type StoredFile = ReturnType<
  ReturnType<ReturnType<typeof getStorage>['bucket']>['file']
>

/** Makes a link to `file` that works until `expires`. */
export type SignExportUrl = (
  file: StoredFile,
  expires: Date,
  fileName: string,
) => Promise<string>

/** `exports/{uid}/`: the trailing slash keeps longer uids out. */
export const exportPrefix = (uid: string) => `exports/${uid}/`

export const exportRecords = (uid: string) =>
  db().collection('dataExports').doc(uid).collection('exportLinks')

const onEmulator = () =>
  Boolean(
    process.env.FIREBASE_STORAGE_EMULATOR_HOST ||
    process.env.STORAGE_EMULATOR_HOST,
  )

/**
 * Emulator lane only: a Firebase download-token URL, which skips the rules
 * that deny clients. Never in production: a token URL does not expire.
 * Built here because the Admin SDK's `getDownloadURL` reads the token
 * through that same rules-checked endpoint, which the emulator refuses.
 */
async function emulatorDownloadUrl(file: StoredFile): Promise<string> {
  const token = randomUUID()
  await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } })
  const host =
    process.env.STORAGE_EMULATOR_HOST ??
    `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`
  const name = encodeURIComponent(file.name)
  return `${host}/v0/b/${file.bucket.name}/o/${name}?alt=media&token=${token}`
}

/**
 * Production: a V4 signed GET URL. Cloud Functions hold no private key, so
 * the library signs through IAM `signBlob` (Service Account Token Creator
 * on the Functions service account). The Storage emulator has no IAM and
 * signing fails there, so the emulator lane gets the emulator's media URL.
 */
export const signExportUrl: SignExportUrl = async (file, expires, fileName) => {
  if (onEmulator()) return emulatorDownloadUrl(file)
  const [url] = await file.getSignedUrl({
    version: 'v4',
    action: 'read',
    expires,
    responseDisposition: `attachment; filename="${fileName}"`,
    responseType: 'application/json',
  })
  return url
}

export function createFirebaseExportLinkStore(config: {
  bucket: string
  sign?: SignExportUrl
}): ExportLinkStore {
  const sign = config.sign ?? signExportUrl
  const bucket = () => getStorage().bucket(config.bucket)
  return {
    current: async (uid, now) => {
      // TTL deletes expired records only within about a day, so the
      // expiry is checked here, with time left to use the link.
      const usableUntil = new Date(now.getTime() + EXPORT_LINK_MIN_REMAINING_MS)
      const found = await exportRecords(uid)
        .where('expireAt', '>', Timestamp.fromDate(usableUntil))
        .orderBy('expireAt', 'desc')
        .limit(1)
        .get()
      const record = found.docs[0]
      if (!record) return null
      return {
        url: record.get('url'),
        expiresAt: (record.get('expireAt') as Timestamp).toDate().toISOString(),
      }
    },
    create: async (uid, body, now) => {
      const exportId = randomUUID()
      const path = `${exportPrefix(uid)}${exportId}.json`
      const file = bucket().file(path)
      await file.save(body, {
        resumable: false,
        contentType: 'application/json',
      })
      const expires = new Date(now.getTime() + EXPORT_LINK_TTL_MS)
      const url = await sign(file, expires, exportFileName(now))
      // The file first: a record never points at nothing. A file without a
      // record is removed by the bucket's lifecycle rule.
      await exportRecords(uid)
        .doc(exportId)
        .set({
          path,
          url,
          createdAt: Timestamp.fromDate(now),
          expireAt: Timestamp.fromDate(expires),
        })
      return { url, expiresAt: expires.toISOString() }
    },
    deleteAll: async (uid) => {
      await bucket().deleteFiles({ prefix: exportPrefix(uid) })
      await db().recursiveDelete(db().collection('dataExports').doc(uid))
    },
  }
}
