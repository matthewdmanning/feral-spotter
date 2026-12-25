---
status: accepted
---

# A submitted Sighting belongs to a saved upload queue

Finished used to wait for the photo uploads, then send `metadata.json` from
the draft stores. It now hands the Submission to a saved queue and returns
Home at once (#590, #581). This replaces the upload wait and the
`uploads-unfinished` outcome of [ADR-0006](0006-submission-draft-boundary.md).

## Decision

- `useSubmittedQueueStore` (AsyncStorage `submitted-queue`) is outside the
  draft boundary. An entry holds everything `metadata.json` needs, the owner's
  uid, the history row id, its status and its own copies of the photo files
  under `documents/submission-queue/<submissionId>/`.
- `submitDraft()` copies the files, saves the entry and waits for the write,
  and only then moves the row to Sending and tears the draft down.
- One worker sends entries oldest first, one at a time. It uploads the missing
  photos, confirms each object is still there, then writes `metadata.json`.
  It never sends metadata for a partial set.
- A failure marks the row Failed, keeps the entry and retries with a doubling
  delay. Launch, sign-in, reconnect and return to the app retry at once.
- Only the entry's account sends it.
- Discard, Reset and start-up cleanup never delete files or cloud objects that
  an entry owns.
- An entry leaves the queue when it has been sent, when the server says its
  data was deleted, or when the user deletes their data or account.

## Consequences

- Sharing choices are fixed at Finished. An Organization revoked before the
  send gets no grant. Changed sharing settings hold the grant for the user to
  confirm again.
- The server allows 10 open upload grants (`MAX_GRANTED_SUBMISSIONS`, raised
  from 3 by ADR-0005's 2026-12-24 amendment), each for 30 minutes
  (`UPLOAD_GRANT_TTL_MS`), and a failed entry keeps its grant. The worker
  therefore starts no new entry while 9 entries hold one
  (`MAX_QUEUED_UPLOAD_GRANTS`), which leaves one for the current draft. Held
  grants are known only to the running app: after a restart, a refusal
  `too_many_open_submissions` is still possible, and the queue retries.
- An entry that can never be sent (a limit that does not lift) stays, with its
  reason on the Sightings screen. There is no control to delete one entry.
- Queued files are in the documents folder, so device backups may include them.
- No Functions or rules change.
