# Slow flow tests

**Scope:** tooling
**Issues/spec:** #634, [testing.md: Slow tests](../agents/testing.md#slow-tests)
**Date:** 2026-12-28
**Branch/PR:** `dev/wizardly-keller-lnzuen` (#628)

## Intent

**Purpose:** Keep pre-push and CI Jest runs from failing on load. Some flow tests pass alone but overrun Jest's 5 s limit under parallel load. A plain `jest` run now skips them. Run them with `npm run test:slow -- [paths]`.

## How a test was chosen

- Failed with a timeout in a pre-push run, or
- took 2.5 s or more (half the limit) in a full parallel `jest` run on 2026-12-28. That run took 151 s over 208 suites. A 4 s cutoff still let a 3.2 s test time out in pre-push.
- A parameterized `.each` group is marked as a whole when one case qualifies. Its cases share setup.
- Every test in `flow.managePhotos.model.test.tsx` is slow. Each ran 3 to 4.4 s.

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

## 2026-12-28 — extension

**Purpose:** a 3.2 s Manage Photos test still timed out in pre-push. Lower the cutoff from 4 s to 2.5 s.
**Change:** marked these tests slow as well.

| File                                                                                       | Test or group                                                                     | Full-run time |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------- |
| `src/features/draft-submission/screens/photos/__tests__/flow.managePhotos.model.test.tsx`  | all remaining tests                                                               | 3.2 to 3.5 s  |
| `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx`           | deleteSightings=%s: deletes the account and forgets it on the device              | 2.8 s         |
| `src/features/organizations/membership/screens/__tests__/flow.organization.test.tsx`       | open an organization, refresh approval, honor sharing rollout, …                  | 3.4 s         |
| `src/features/organizations/sharing/screens/__tests__/flow.sharedSightingsScreen.test.tsx` | a selected sighting shows readable cat details and loads its photos one at a time | 3.3 s         |
| `src/features/organizations/membership/screens/__tests__/flow.memberships.test.tsx`        | Arrange reorders cards by drag; …                                                 | 3.2 s         |
| same                                                                                       | foreground refresh cannot discard an in-flight membership mutation                | 3.6 s         |
| `src/workflows/photo-entry/hooks/__tests__/flow.noPhotosPrompt.test.tsx`                   | Cat List with no photos stays put and asks; …                                     | 2.9 s         |
| same                                                                                       | after Just Describe, Cat List stops asking until Annotate Photos                  | 2.8 s         |
| `src/features/organizations/hooks/__tests__/organizationsFlag.test.ts`                     | concurrent refreshes share one evaluation and send no event; …                    | 3.1 s         |
| same                                                                                       | offline with no stored evaluation: the build flag decides                         | 3.1 s         |
| `__tests__/RootLayout.organizations.test.tsx`                                              | opens the Organizations route only while Organizations is %s                      | 3.3 s         |
| `src/features/settings/screens/settings/__tests__/flow.communications.test.tsx`            | subscribes an account without an address once a valid one is verified, …          | 3.4 s         |
| `src/features/organizations/membership/components/__tests__/flow.leaveChoices.test.tsx`    | default leaving revokes everything, …                                             | 2.5 s         |
| `src/features/annotate/screens/annotate/__tests__/flow.tutorialHighlights.model.test.tsx`  | `%s` (every step through Finish; Skip part way)                                   | 3.9 s         |
| `__tests__/RootLayout.startup.test.tsx`                                                    | holds submission routes during cleanup while leaving the camera route available   | 3.0 s         |
| `src/features/draft-submission/hooks/__tests__/flow.catPass.test.tsx`                      | %s returns to the one Cat List                                                    | 2.9 s         |
| `src/features/camera-control/hooks/__tests__/flow.cameraDone.test.tsx`                     | Done from Home opens Submission Details in place of Camera                        | 3.1 s         |
| same                                                                                       | Done after Take More Photos returns to the open Submission Details                | 2.6 s         |
| `src/features/settings/screens/settings/__tests__/policyLinks.test.tsx`                    | a device that cannot open the page says so                                        | 2.7 s         |
