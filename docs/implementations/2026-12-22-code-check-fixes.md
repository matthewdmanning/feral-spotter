# Code check fixes

**Scope:** fix
**Issues/spec:** `docs/test-drives/2026-12-21-code-check.md` (PR #592) and its lint comment
**Date:** 2026-12-22
**Branch/PR:** `dev/awesome-planck-v73tle`, stacked on PR #591

## Scope

**Out of scope / not addressed:**

- Finding 2, shares after deletion: excluded by the request.
- Finding 13, unverified opt-out: left as is (see below).
- Splitting very large files: a refactor, and Android cannot be built here.

## Intent

**Purpose:** fix the defects the code check found.

## Design decisions and reasoning

- **Future time:** pulled back to now. Android's time dialog has no maximum.
- **Coarse fix and restart:** see the 2026-12-22 amendment to ADR 0002.
- **Buckets:** organization functions use `GCS_BUCKET_NAME` when set, else the
  default bucket. Emulator and release behavior do not change.
- **Unverified opt-out:** kept. Refusing it would stop a user who confirmed by
  email, but never verified their account, from opting out in the app. The
  reported case needs a listed address with no account.
- **`Permission.injured`:** removed. Old records keep the stored value, unread.

## What shipped

- Android Cancel on the date or time dialog saves nothing.
- A chosen time stays editable.
- Screen readers can reorder sortable rows.
- A second tap on Annotate Confirm no longer marks the next photo.
- A stale upload refusal no longer explains a later failure.
- Editing a saved cat drops an unfinished pass's boxes.
- Camera errors show a message.
- The expanded crop bubble uses the photo's shape.
- The iOS leave dialog no longer shows Exit.
- Tutorial text matches the current gestures and lives in the text config.
- `disableLowLightBoost` is gone from JS, Kotlin and Swift.
- The lint error in the submission store migration is fixed.

## Tests

| Test file                                | What it verifies                         |
| ---------------------------------------- | ---------------------------------------- |
| `useDateTimePicker.test.ts`              | Cancel saves nothing                     |
| `CreateScreen.locationCommit.test.tsx`   | A coarse first reading is stored         |
| `CreateScreen.timeUnknown.test.tsx`      | A chosen time is still a button          |
| `useAnnotatePass.staleTap.test.ts`       | A stale confirm is ignored               |
| `useCatSubmit.saveNavigation.test.ts`    | Unfinished pass boxes are dropped        |
| `SortableList.a11y.test.tsx`             | Screen reader reorder                    |
| `useSubmissionSubmit.submitFlow.test.ts` | Refusal now comes from a refusing upload |

**Not tested:** GPS restart, camera error message, crop bubble shape, iOS dialog.

## Verification status

**Run and passing:** `npm run typecheck`, `npm run lint`, `npm test`,
`npm run format:check`, `functions/ npm test`.

**Unverified:** device, on-screen, rules, emulator and Android unit tests.
Swift and Kotlin were not compiled here.
