/**
 * Firebase adapter for `ExportLinkStore` (ADR-0011): the copy in Cloud
 * Storage under `exports/{uid}/`, one Firestore record per copy under
 * `dataExports/{uid}/exportLinks`, and a fresh V4 signed URL per request.
 * The record holds no link: links are signed on demand. Clients reach neither:
 * storage.rules and firestore.rules deny them.
 */

import { randomUUID } from 'node:crypto'
import { Timestamp } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { db } from '../organizations/store'
import {
  EXPORT_COPY_MIN_REMAINING_MS,
  EXPORT_COPY_TTL_MS,
  exportFileName,
  linkExpiry,
  type ExportLink,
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
  /** A fresh link to the copy at `path`, never outliving the copy. */
  const link = async (
    path: string,
    createdAt: Date,
    copyExpires: Date,
    now: Date,
  ): Promise<ExportLink> => {
    const expires = linkExpiry(now, copyExpires)
    const url = await sign(
      bucket().file(path),
      expires,
      exportFileName(createdAt),
    )
    return { url, expiresAt: expires.toISOString() }
  }
  return {
    current: async (uid, now) => {
      // TTL deletes expired records only within about a day, so the
      // expiry is checked here, with time left to use the link.
      const usableUntil = new Date(now.getTime() + EXPORT_COPY_MIN_REMAINING_MS)
      const found = await exportRecords(uid)
        .where('expireAt', '>', Timestamp.fromDate(usableUntil))
        .orderBy('expireAt', 'desc')
        .limit(1)
        .get()
      const record = found.docs[0]
      if (!record) return null
      return link(
        record.get('path') as string,
        (record.get('createdAt') as Timestamp).toDate(),
        (record.get('expireAt') as Timestamp).toDate(),
        now,
      )
    },
    create: async (uid, body, now) => {
      const exportId = randomUUID()
      const path = `${exportPrefix(uid)}${exportId}.json`
      const file = bucket().file(path)
      await file.save(body, {
        resumable: false,
        contentType: 'application/json',
      })
      const copyExpires = new Date(now.getTime() + EXPORT_COPY_TTL_MS)
      // The file first: a record never points at nothing. A failed record
      // write deletes the file, so a retry leaves no stray copy; the
      // bucket's lifecycle rule is the backstop for a crash in between.
      // The record before the link: a failed signing leaves a copy that the
      // next request links to.
      try {
        await exportRecords(uid)
          .doc(exportId)
          .set({
            path,
            createdAt: Timestamp.fromDate(now),
            expireAt: Timestamp.fromDate(copyExpires),
          })
      } catch (error) {
        await file.delete({ ignoreNotFound: true })
        throw error
      }
      return link(path, now, copyExpires, now)
    },
    deleteAll: async (uid) => {
      await bucket().deleteFiles({ prefix: exportPrefix(uid) })
      await db().recursiveDelete(db().collection('dataExports').doc(uid))
    },
  }
}
