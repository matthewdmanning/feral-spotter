# Slow flow tests

**Scope:** tooling
**Issues/spec:** #634, [testing.md: Slow tests](../agents/testing.md#slow-tests)
**Date:** 2026-12-28
**Branch/PR:** `dev/wizardly-keller-lnzuen` (#628)

## Intent

**Purpose:** Keep pre-push and CI Jest runs from failing on load. Some flow tests pass alone but overrun Jest's 5 s limit under parallel load. A plain `jest` run now skips them. Run them with `npm run test:slow -- [paths]`.

## How a test was chosen

- Failed with a timeout in a pre-push run, or
- took 4 s or more (80% of the limit) in a full parallel `jest` run on 2026-12-28. That run took 151 s over 208 suites.

## Slow tests

| File                                                                                                 | Test or block                                                                          | Evidence                                     |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| `src/features/draft-submission/screens/cats/__tests__/CatObservations.addPhotos.model.test.tsx`      | block: Cat Observations add-photos button — model-based test                           | earlier opt-in                               |
| `src/features/draft-submission/screens/cats/__tests__/flow.catObservationForm.model.test.tsx`        | block: Cat Observations form — model-based test                                        | earlier opt-in                               |
| `src/features/draft-submission/screens/photos/__tests__/flow.managePhotos.model.test.tsx`            | block: Manage Photos — model-based test                                                | earlier opt-in                               |
| same                                                                                                 | block: leaving Cat Observations with unsaved answers                                   | earlier opt-in                               |
| same                                                                                                 | removes a Library pick without touching a file outside the app cache                   | 4.3 s                                        |
| same                                                                                                 | preserves unsaved edits from the photo-limit popup (both cases)                        | 4.0 s, 4.4 s                                 |
| `src/features/settings/screens/settings/__tests__/flow.settingsBack.test.tsx`                        | from another tab, Back skips the visited page and returns to that tab                  | earlier opt-in                               |
| same                                                                                                 | from Submission Details, Back returns to the Sighting                                  | 4.0 s                                        |
| `src/features/annotate/screens/annotate/__tests__/flow.leaveBoxAnnotation.model.test.tsx`            | all 8 leave journeys (`%s, then %s`)                                                   | 4.1 s on the first; the rest share its setup |
| `src/features/organizations/interactions/components/__tests__/flow.pinInteractionsFeedback.test.tsx` | block: pin interaction feedback (6 tests)                                              | 4 timeouts in pre-push                       |
| `src/features/organizations/interactions/components/__tests__/flow.pinInteractions.test.tsx`         | a member reacts, retries a lost comment once, and deletes only their own               | timeout in pre-push; 4.5 s                   |
| `src/features/organizations/membership/screens/__tests__/flow.memberships.test.tsx`                  | the account name is never entered or shown on cards; … switching accounts clears forms | timeout, 5.2 s                               |
| `src/features/organizations/membership/screens/__tests__/flow.organizationsTab.test.tsx`             | the Organizations tab shows the memberships while the feature is on                    | 5.4 s                                        |

## Verification

- Lint and `tsc --noEmit` pass.
- A plain `jest` run over the changed files skips 33 tests and passes 19.
- Not run: `npm run test:slow`. Only the user runs it.
