---
status: accepted
---

# Data export by short-lived link

Download My Data stores the copy in Cloud Storage and gives the app a signed link, valid one hour. Firestore records each link. Amended 2026-12-12: the copy is kept a day, and each request signs a fresh link of up to 12 hours (see the amendment below).

Decided 2026-12-01 by the project owner (#545).

## Why

- The copy in the callable's response needed a folder picker and file-system code on the device, which differ between Android and iOS.
- A link opens in the browser, which downloads the file. The app needs no file permissions.
- Firebase covers each step: Admin SDK signed URLs, Storage lifecycle rules, Firestore TTL. No other service is needed.
- Firestore is already server-only (ADR-0008, ADR-0009). It finds a caller's live link without listing Storage.

## Decision

- `exportUserData` builds the copy as before, stores it at `exports/{uid}/{exportId}.json` and answers `{ url, expiresAt }`. The uid comes from the verified ID token.
- `dataExports/{uid}/exportLinks/{exportId}` holds `{ path, url, createdAt, expireAt }`. A live link is returned again instead of building a new copy.
- The link is a V4 signed GET URL, valid one hour, with an attachment file name. Cloud Functions sign through IAM `signBlob`, so the Functions service account needs Service Account Token Creator on itself. A signed URL must stay under 12 hours: `signBlob` keys rotate.
- `storage.rules` and `firestore.rules` deny clients.
- Expiry: a TTL policy on `exportLinks.expireAt`; a Storage lifecycle rule deletes `exports/` objects one day after upload. TTL can lag about a day, so the server checks `expireAt` itself.
- Erasure: `deleteAccount` and `deleteUserData` delete the caller's export files and records at once.
- One port, `ExportLinkStore`, holds Storage, Firestore and signing. On the emulators, where signing fails, it returns a download-token URL; production never sets a token, since a token URL does not expire.

## Consequences

- Deploy the TTL policy (`firestore.indexes.json`) and apply `storage.lifecycle.json` with `gcloud storage buckets update --lifecycle-file`, or expired copies stay. That command replaces the bucket's whole lifecycle config: merge any rules already set.
- Grant the signing role before deploying the function, or every request fails.
- A leaked link gives the copy to whoever holds it, for up to an hour.

## Amendment 2026-12-12: the copy is kept a day, with a fresh link per request

Decided by the project owner: a person needs at least 24 hours to download their data. One hour was too short.

- A copy is kept 24 hours (`EXPORT_COPY_TTL_MS`). The record's `expireAt` is the copy's expiry, not a link's. The record holds `{ path, createdAt, expireAt }` and no link.
- Each request within that day signs a fresh link to the same copy. The server does not build it again. A link lasts 12 hours (`EXPORT_LINK_TTL_MS`) or until the copy expires, whichever comes first. The file name keeps the date the copy was built.
- A link cannot simply last 24 hours. `signBlob` guarantees a key verifies for at least 12 hours after signing. A longer link can stop working once the key rotates. A key that does not rotate would be a long-lived secret to guard.
- A copy with less than an hour left gets no new link (`EXPORT_COPY_MIN_REMAINING_MS`). The request builds a new copy instead.
- The record is written before the link is signed. A failed signing leaves a copy that the next request links to, not a stray copy per retry.
- `storage.lifecycle.json` deletes `exports/` objects two days after upload, not one. A copy then outlives its last link.

Consequences:

- A leaked link gives the copy to whoever holds it for up to 12 hours. Anyone signed in to the account can get a new link for the rest of the day.
- A request within the day returns the copy as it was built. The owner decided this is correct: the person gets the data they asked for, at the time they asked. The copy's `readme` opens with its retrieval time, so the file says what moment it shows.
- Apply the changed `storage.lifecycle.json` with the same `gcloud storage buckets update` command.
