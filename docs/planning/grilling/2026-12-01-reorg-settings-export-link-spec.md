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

- File: Cloud Storage `exports/{uid}/{exportId}.json`. `storage.rules` deny all client access.
- Record: Firestore `dataExports/{uid}/links/{exportId}`: `{ path, createdAt, expireAt }`. Rules deny all client access (as ADR-0008/0009).
- Link: V4 signed GET URL, valid 1 hour, `Content-Disposition: attachment; filename="feralspotter-data-YYYY-MM-DD.json"`.
- Expiry: Firestore TTL on `expireAt`; Storage lifecycle rule deletes `exports/` objects after 1 day.
- Erasure: `deleteAccount` and `deleteUserData` call `deleteAll(uid)`.

## Decisions taken

- One live link per account: a repeat tap returns it, so rapid taps build one copy.
- 1-hour link: the app opens it at once; a leaked link dies soon.
- Browser download, not in-app save: no picker, no file-system permissions, same on Android and iOS.
- Content unchanged from today's copy.

## Open for the implementer

- Signing needs the Functions service account to hold `iam.serviceAccounts.signBlob` (Service Account Token Creator on itself).
- The Storage emulator may not serve signed URLs; the emulator lane may need a download-token URL from the adapter. Keep that inside the adapter.
- New Firestore collection: record it in an ADR (new, or an amendment to ADR-0009).
