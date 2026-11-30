# LOW-certainty verification (2026-11-30)

Checks by the main session of the LOW findings in scope-A to scope-E. It also checks four claims that the agents flagged as unverified.

Verdicts:

- **Remove**: the evidence supports removal.
- **Keep**: the evidence goes against the finding.
- **Decide**: the code or the test must change first. The user makes that decision.
- **Agent evidence**: I did not check again. The verdict uses the agent's citations.

## Verdicts with new evidence

| ID   | Verdict                  | Evidence                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-08 | Keep                     | `confirmResetSubmission.test.ts:37-57` checks only the dialog message. No other test presses "Reset" and checks the discard. The file guards #189.                                                                                                                                                                                                                                                                |
| A-15 | Remove                   | `cancelPhotoUpload` is called only through `removePhotoFromDraft.ts:46` and `draftUploads.ts:123`. `draftUploads.test.ts:119-181` runs the same slot reservation.                                                                                                                                                                                                                                                 |
| A-23 | Remove                   | No other test uses `existingCat` (grep over `src/**/*.test.*`). The case is a pass-through. The first case guards #205.                                                                                                                                                                                                                                                                                           |
| A-14 | Decide                   | The user's rule says Auth and Storage tests must use the emulators. This file mocks both. Rewrite it on the emulator. Do not just keep it.                                                                                                                                                                                                                                                                        |
| C14  | Keep                     | Commit `98017bcb` added this check. It fixed a real silent failure when the emulator was forgotten.                                                                                                                                                                                                                                                                                                               |
| C16  | Keep                     | This is the only test of the verify-before-update choice (grep `verifyBeforeUpdateEmail`).                                                                                                                                                                                                                                                                                                                        |
| C17  | Keep                     | No settings test checks a failed sign-out (grep found nothing).                                                                                                                                                                                                                                                                                                                                                   |
| C29  | Keep, move               | `Organizations.ts:25-40` parses and validates the cache. A cache schema change between app versions gives bad data. Move the test to the lib test.                                                                                                                                                                                                                                                                |
| D19  | Decide (higher than LOW) | `modules/native-identification-camera` declares ios and android. Expo autolinks `./modules` into every build (Context7: expo autolinking docs). `package.json` has no exclusion. So `LegacyCameraScreen` (`screens/camera/index.tsx:30`) never runs on a device. The `useCameraCapture*` tests and the permission-gate model guard that path only. Remove the fallback code and its tests together, or keep both. |
| D20  | Decide                   | `functions/src/auth/emulator-tests/unlinkSignInProvider.emulator.test.ts` covers the server side only. The app flow tests keep the provider state in the test. This is a rewrite, not a removal.                                                                                                                                                                                                                  |
| B02  | Keep (finding is wrong)  | `analyticsDistinctId.test.ts` pins literal ids (`'u1~1'`). If the app test pins the same literals, a change to either copy fails its own test. The claim "cannot detect drift" is false.                                                                                                                                                                                                                          |
| B17  | Decide                   | `storage.rules:119-126` still has the legacy-extension branch. If you remove the test alone, a live security rule has no test. Remove the rule branch and the test together, or keep both.                                                                                                                                                                                                                        |
| B18  | Decide                   | Same as B17. It depends on whether `listStored` is the ledger recovery path.                                                                                                                                                                                                                                                                                                                                      |
| E19  | Keep (trim assert)       | Unistyles throws "first breakpoint must start from 0" (`HybridStyleSheet.cpp:160`). The Jest mock does not check this. Keep the case. Drop the extra `toContain(0)` assert.                                                                                                                                                                                                                                       |
| E28  | Agent evidence: trim     | `ErrorBoundary.test.tsx:21-24` has 3 denied rows. One denied row plus the allowed row is enough.                                                                                                                                                                                                                                                                                                                  |

## Flagged claims outside the LOW tables

| ID           | Verdict        | Evidence                                                                                                                                                                                                                                                  |
| ------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E30 (MEDIUM) | Confirmed risk | `annotationTutorial: __DEV__` (`constants.ts:34`). Both suites (`Android smoke`, `Cat Form accessibility probe`) run `capture-and-save-cat.yaml`. Its step `assertVisible: 'Quick annotation walkthrough'` fails on a release build. Not run on a device. |
| D14 (HIGH)   | Confirmed      | `flow.settingsHub.test.tsx:1-2` imports `authProvider` twice. The file does not parse. This is in the uncommitted working tree.                                                                                                                           |

## Agent evidence only (not checked again)

| ID            | Verdict                                                                       |
| ------------- | ----------------------------------------------------------------------------- |
| A-24          | Keep. It is a note, not a removal.                                            |
| B04, B16, E25 | Remove. Each is a merge into a sibling case.                                  |
| B05           | Remove 2 of the 3 empty-request cases. Low value either way.                  |
| B07           | Keep. The emulator covers "first choice" only by its effect.                  |
| B12           | Keep. A fail-closed check on corrupt state is cheap protection.               |
| B13           | Rewrite to use `renderRouter`. This is not a removal.                         |
| C20           | Remove.                                                                       |
| C30, D21      | These are name and doc-comment debt. Fix them when the files are next edited. |
| E16           | Keep. The Home wiring checks have no other test.                              |
| E18, E26      | Remove.                                                                       |
| E20           | Remove (merge).                                                               |
| E21           | Keep. A downgrade from a newer build can store an unknown mode.               |
| E27           | Remove the style-constant asserts.                                            |
