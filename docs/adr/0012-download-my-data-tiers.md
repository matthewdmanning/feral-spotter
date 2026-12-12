---
status: accepted
---

# Download My Data in tiers

Download My Data grows in tiers. The current tier ships one JSON copy by the signed link of ADR-0011. The app's request for the link times out. Re-authentication and a documented archive come in a later release.

Decided 2026-12-11 by the project owner, when local and origin `reorg-settings` were merged.

## Why

- Two designs conflicted. One saved the copy through a device folder picker. The other served it from Cloud Storage by a signed link (ADR-0011). The owner kept the link.
- The owner's reference on personal data downloads ([user_personal_data_download.md](../references/user_personal_data_download.md), no sources cited) recommends a pre-signed cloud storage URL that expires, and lifecycle rules that delete old copies. ADR-0011 does both.
- The same reference also asks for re-authentication before an export starts, rate limits, a README, ISO 8601 UTC times and an archive with media. The current tier has none of these.
- Uploads will likely be reprocessed before storage and use. The copy contents will change, so a fixed archive layout now would be early.

## Decision

- Current tier: ADR-0011 as built and amended. The app's link request times out (`EXPO_PUBLIC_EXPORT_USER_DATA_TIMEOUT_MS`, 60 s by default). One JSON copy of the account, consent records, Sighting metadata (photos listed, not included) and organization records.
- The copy contents are not a contract. They follow what the server holds after reprocessing.
- Later release, security:
  - Re-authenticate before an export starts.
  - Limit how often one account can export.
- Later release, format:
  - Expand the README. The copy already opens with a `readme` field: its retrieval time and what each section holds.
  - Use ISO 8601 UTC times.
  - Show readable labels in place of internal codes.
  - Package the copy as an archive, with media when the stored media is final.
  - Move to a background job with a notice if a build gets too slow for one request.

## Consequences

- The download link needs no sign-in. Anyone who has the link can download the copy until it expires (up to 12 hours; ADR-0011 amendment 2026-12-12).
- Only the request for a link needs sign-in: a Firebase Auth ID token from any provider (Google or email). The account need not have signed in recently. A thief with a signed-in phone can get the whole copy with one tap until re-authentication ships.
