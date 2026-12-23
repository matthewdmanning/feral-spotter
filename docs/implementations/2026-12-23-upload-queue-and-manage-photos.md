# Submitted upload queue (#590, #581) and Manage Photos (#610)

Part of #597. Design: [ADR-0013](../adr/0013-submitted-sighting-upload-queue.md).

## Upload queue

- `hooks/useSubmittedQueueStore.ts`: the saved entries.
- `lib/queueFiles.ts`: each entry's photo copies; folders with no entry are
  swept at start-up.
- `lib/submittedQueue.ts`: the worker, retry delay, purge and hold.
- `lib/send.ts`: sends from the entry, not the draft stores.
- `components/SubmittedQueueRuntime.tsx`: retries on launch, sign-in,
  reconnect and foreground.
- `lib/draft.ts`: `submitDraft()` queues. A crash between saving the entry and
  clearing the draft is settled at start-up.
- Sightings cards show the photo count uploaded, and the refusal reason or
  "Upload will retry".
- The "Photos Still Uploading" popup is gone.

### Lifecycle cases

| Case                                      | Result                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| New Sighting, Reset, Discard              | The entry, its files and cloud objects stay.                                                                 |
| App closed                                | The entry is read again and uploads resume.                                                                  |
| Sign-out, another account                 | Entries wait for their owner.                                                                                |
| Delete My Data                            | Refused while metadata is being written. Sending is held, then that account's entries and files are removed. |
| Account deletion                          | That account's entries and files are removed; others are kept.                                               |
| Photo swept after 7 days without metadata | It uploads again before metadata.                                                                            |
| Server says the data was deleted          | The entry and its history row are removed.                                                                   |

## Manage Photos

- Route `submission/photos`; screen `screens/photos/`.
- Entry points: Box Annotation, Cat Observations (below Clear), Sighting
  Details, and the photo-limit popup.
- Removal uses `removePhotoFromDraft`. It removes the photo's boxes and cat
  links and the app's cache file. A Library original is never touched. A saved
  cat stays, even with no photo left.
- Opening it ends the cat pass. A saved cat keeps its boxes. An unsaved cat is
  dropped only after "Remove this cat?" is confirmed.
- Done: new photos open Box Annotation over Sighting Details. Otherwise
  Sighting Details, headed "Submit Sighting".

## Choices

- Manage Photos asks before dropping an unsaved cat, so that "no new photos
  returns to Sighting Details" never loses one silently.
- Unsaved answers on an open Cat Observations form are dropped only after
  "Discard your changes?" is confirmed.

## Needs test drive

- Finished, close the app, reopen: the upload completes (Sightings).
- Queued files survive on both platforms; airplane mode, then reconnect.
- Manage Photos from each entry point, the camera popup and Box Annotation on
  iOS (both are full-screen modals); both themes and 200% text.

## 2026-12-23 — fix

**Purpose:** Review of #614: keep view logic out of views.
**Change:** `useUploadStatus` builds the card's upload lines. `useManagePhotos` holds the screen's state and Done. The open-limit message no longer asks the user to retry. Unused `whenUploadsSettled` and `isQueueIdle` are removed.

## 2026-12-23 — extension

**Purpose:** the #614 review found untested retry and leave-screen behaviour.
**Change:** tests for `SubmittedQueueRuntime`, retry delay growth and the unsaved-edit warning. `flow.managePhotos` now fakes only Storage and uses FlashList's `jestSetup`. Flick gesture wiring is covered in `useBoundingBoxFrame.flick.test.tsx`.

## 2026-12-23 — Manage Photos keeps unsaved answers

**Purpose:** Review of #614: the photo-limit popup, and a described cat with no boxes, lost answers without asking.
**Change:** an open Cat Form reports unsaved answers to `useUnsavedCatFormStore`, and `openManagePhotos` reads it, so every entry point asks "Discard your changes?". The `unsavedEdits` parameter is gone. Manage Photos' bottom buttons add the bottom inset.

## 2026-12-23 — fix (open gaps after the PR #614 review)

**Purpose:** Back out of Cat Observations dropped answers without asking. Failed queued Sightings could use up the server's open upload grants. Two test files left a retry timer running, so Jest did not exit.
**Change:** `useAbandonCatGuard` also asks "Discard your changes?"; Save, Remove and an agreed discard forget the answers first (`forgetUnsavedAnswers`), so they are not asked about again. The queue starts no new entry while two hold a grant ([ADR-0013](../adr/0013-submitted-sighting-upload-queue.md)). The queue tests clear the timer. `wipeDeviceData.queue.test.ts` follows a kept row through to Submitted.

## 2026-12-23 — fix (say why a Sighting cannot upload)

**Purpose:** A missing or oversized photo file showed "Upload will retry", though no retry can work.
**Change:** after a failed upload, `lib/upload/photoFileProblem.ts` checks the photo's own file and records `photo_file_missing` or `photo_too_large` as the refusal. The messages for the Sighting limit, the storage limit and an unverified email now say what it means for this Sighting. There is still no control to delete one entry: these cases are too unlikely to need it.
