# Code check, 2026-12-21

Checked commit `b13ef22` (head of PR #591). No code was changed.

## Automated checks

| Check                                   | Result            |
| --------------------------------------- | ----------------- |
| `npm run typecheck`                     | Pass              |
| `npm run format:check`                  | Pass              |
| `npx expo lint src __tests__ functions` | **Fail, 1 error** |
| `npx jest`                              | Pass, 938 tests   |
| `functions/ npm test`                   | Pass, 183 tests   |

The lint error is at `src/shared/hooks/useSubmissionStore.ts:253-254`.
It breaks `consistent-type-assertions`. It is new in PR #591, not on `main`.

## Method and limits

- Findings come from reading code.
- Only finding 1 has a test that reproduced it.
- Not run: rules tests, Android unit tests, Maestro, device tests.
- Skimmed or unread: most native Android core helpers, `scripts/`, most `plugins/`.
- UI was checked in code only, not on screen.

## High

1. **Android: Cancel on the time picker saves "now".**
   - `useDateTimePicker.ts:46` ignores `event.type`.
   - The library calls `onChange` on dismiss too.
   - Cancelling both steps saves the current time as manual.
   - Fix: return early when `event.type === 'dismissed'`.

2. **Delete My Data leaves organization shares visible.**
   - `deleteUserData` never touches organization permissions.
   - Members still see location, cat details and contact.
   - `sharedPermissionPage` reads Firestore only, not the deleted files.
   - The warning says all Sightings "will be deleted" (`settingsCopy.ts:63`).
   - The implementation note says organization data is excluded on purpose.
   - Applies only where Organizations is on.
   - Decide: revoke shares too, or say they remain.

3. **Coarse GPS is lost on an early submit.**
   - A fix commits only at under 50 m, or after 5 minutes.
   - `useDraftSync.ts:129` copies only resolved fixes.
   - Submitting sooner sends no coordinates.
   - ADR 0002 does not cover submitting before it settles.
   - After an app restart, nothing restarts GPS capture.

## Medium

4. **Future times are accepted.** The time step has no upper limit.
5. **A chosen time cannot be edited.** Only Reset can fix a mistake.
6. **Sortable list is unusable with a screen reader.**
   - `SortableList.tsx:134` says `adjustable`.
   - It has no `accessibilityActions`, so reordering cannot work.

## Low

7. A quick double tap on Annotate Confirm may misplace a box.
   - `useAnnotatePass.ts:90` uses the current index, not the tapped photo.
8. A stale upload refusal can show a wrong reason (`draft.ts:296`).
9. Editing a saved cat after restart may leave orphan boxes (`useCatSubmit.ts:117`).
10. Native camera errors are never shown. The shutter just stays disabled.
11. The expanded crop bubble assumes a square photo (`InsetCropBubble.tsx:149`).
12. "Exit" on the consent decline dialog does nothing on iOS.
13. Email sync trusts unverified addresses.
    - Someone could unsubscribe an address they do not own.
    - Only if that address has no account yet.
14. Organization functions use the default bucket.
    - Uploads use `GCS_BUCKET_NAME`.
    - If they differ, sharing fails with "Sighting not found".
15. Tutorial text describes old gestures (dev builds only).

## Code quality

- `disableLowLightBoost` does nothing.
  - JS hard-codes `false`; Android and iOS never read it.
- `Permission.injured` is now always false for new Sightings.
- Copy outside the text config: tutorial, `email-opt-in` footnote.
- Very large files:
  - `CameraSessionController.kt`, 1301 lines.
  - `NativeIdentificationCameraView.swift`, 869 lines.
  - `text.ts`, 735 lines.

## Looked sound

- Draft send, upload queue, upload admission.
- Storage and Firestore rules.
- Account deletion, auth, consent, permissions.
- Membership and sharing request handling.
- No hard-coded colors found in style files.
