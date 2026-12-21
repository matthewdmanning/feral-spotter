# Sighting Details cleanup (#582)

Purpose: the Sighting Details screen repeated its own header, offered a
Reset beside it, and showed a per-cat injured control for the whole Sighting.

Change:

- The nav header title is "Sighting Details" (`navigationCopy.sightingDetails`).
- The in-screen "Sighting" header row and its Reset button are gone. Reset
  stays on Home and in the Back prompt's discard path. `useSubmissionSubmit`
  no longer returns `handleReset`.
- `submissionCopy.location.label` reads "Location Recorded".
- The "Report an injured cat" checkbox and its notice are gone from
  `SubmissionOrganizations`. The `report_injured` store field, payload and
  history reads are untouched (no UI sets it now).
- #581 (upload buffer) is not part of this change: uploads are tied to the
  single draft and are not persisted, so it needs a redesign.
