# Download My Data by link: workflow spec

Spec only. No code yet. Implementation: #545.

## Goal

Download My Data hands the user a short-lived download link. The server builds the copy and stores it; the app only asks for a link and opens it. This replaces the folder picker and the JSON-in-response `exportUserData` call.

## Workflow

1. The user taps "Download My Data" (Privacy and Data → Your Data). The button shows a busy state.
2. The app calls `requestExportLink()`.
3. The server, uid from the ID token only:
   1. Returns the caller's unexpired link, if one exists.
   2. Otherwise builds the copy with the existing `handleExportUserData` ports (same content: account, consent, Sightings with photos listed not included, organizations).
   3. Calls `ExportLinkStore.create(uid, copy)`, which stores the file and returns `{ url, expiresAt }`.
4. The app opens the URL in the browser, which downloads the file.
5. Failure: no link, nothing opened, "Could not download data".
6. Cleanup: an expired link stops working; its file and record are deleted. Account deletion and Delete My Data delete the caller's exports too.

## Thin interface

Client port, `src/workflows/user-data-export/lib/exportLink.ts`:

```ts
export interface ExportLink {
  url: string
  expiresAt: string // ISO 8601
}

/** Ask the server for a download link to the caller's data copy. */
export type RequestExportLink = () => Promise<ExportLink>
```

Server port, `functions/src/export/exportLinks.ts`:

```ts
export interface ExportLinkStore {
  /** The caller's live link, or null. */
  current(uid: string, now: Date): Promise<ExportLink | null>
  /** Store `body` for `uid` and return a link to it. */
  create(uid: string, body: string, now: Date): Promise<ExportLink>
  /** Erasure: delete every stored copy and record of `uid`. */
  deleteAll(uid: string): Promise<void>
}
```

The callable composes the export ports with one `ExportLinkStore`. Storage paths, Firestore records and URL signing live only inside the Firebase adapter. A different host changes one adapter, not the workflow or the app.

## Firebase adapter (target)

Checked against Google's docs on 2026-12-01: Firebase covers every step. No other Google service is needed.

- File: Cloud Storage `exports/{uid}/{exportId}.json`. `storage.rules` deny all client access.
- Record: Firestore `dataExports/{uid}/exportLinks/{exportId}`: `{ path, url, createdAt, expireAt }`. Rules deny all client access (as ADR-0008/0009).
- Link: Admin SDK `file.getSignedUrl({ version: 'v4', action: 'read', expires, responseDisposition })`, valid 1 hour, `attachment; filename="feralspotter-data-YYYY-MM-DD.json"`.
  - Cloud Functions hold no private key: the library signs through the IAM `signBlob` API. The Functions service account needs `iam.serviceAccounts.signBlob` on itself (role Service Account Token Creator) and read access to the object.
  - Keep validity under 12 hours: `signBlob` keys rotate, and a longer URL can stop working early.
- Expiry:
  - Firestore TTL policy on `expireAt` (collection group `exportLinks`). TTL deletes within about 24 hours, not at once, so `current()` checks `expireAt` itself and ignores expired records.
  - Storage Object Lifecycle rule: `Delete` when `age: 1` and `matchesPrefix: ["exports/"]`. Age counts from upload. A rule change can take up to 24 hours to apply. The repo has no lifecycle config yet; add one (for example `storage.lifecycle.json`) and apply it with `gcloud storage buckets update --lifecycle-file`.
- Erasure: `deleteAccount` and `deleteUserData` call `deleteAll(uid)`, which deletes the `exports/{uid}/` prefix and the `dataExports/{uid}` records at once, without waiting for expiry.
- Emulator lane: the Storage emulator does not model IAM, and `getSignedUrl` against it fails for lack of credentials. When a Storage emulator host is set, the adapter sets a download token and returns a token URL. That branch stays inside the adapter; production never sets a token.

## Decisions taken

- One live link per account: a repeat tap returns it, so rapid taps build one copy.
- 1-hour link: the app opens it at once; a leaked link dies soon.
- Browser download, not in-app save: no picker, no file-system permissions, same on Android and iOS.
- Content unchanged from today's copy.

## Open for the implementer

- New Firestore collection: record it in an ADR (new, or an amendment to ADR-0009).

## Sources

- [V4 signing with Cloud Storage tools](https://docs.cloud.google.com/storage/docs/access-control/signing-urls-with-helpers)
- [Node.js V4 GET signed URL sample](https://docs.cloud.google.com/storage/docs/samples/storage-generate-signed-url-v4)
- [IAM `signBlob`](https://docs.cloud.google.com/iam/docs/reference/credentials/rest/v1/projects.serviceAccounts/signBlob)
- [Create signatures](https://docs.cloud.google.com/storage/docs/authentication/creating-signatures)
- [Firestore TTL policies](https://firebase.google.com/docs/firestore/ttl)
- [Object Lifecycle Management](https://docs.cloud.google.com/storage/docs/lifecycle)
- [Storage emulator](https://firebase.google.com/docs/emulator-suite/connect_storage)
- [nodejs-storage #2197: signing against an emulator](https://github.com/googleapis/nodejs-storage/issues/2197)
