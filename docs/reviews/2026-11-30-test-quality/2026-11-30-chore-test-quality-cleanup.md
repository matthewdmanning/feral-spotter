# Test-quality checklist verification

Date: 2026-11-30
Branch: `chore-test-quality-cleanup`

Verified checklist entries against the current dirty working tree. Test-only cleanup recommendations have been applied, and completed entries removed. Remaining entries are unresolved, partial, or retained coverage.

Verdicts:

- **Keep**: reduction is not supported; test guards distinct or important behavior.
- **Trim**: reduce duplicate assertions/cases, but retain unique coverage.
- **Rewrite**: concern is valid, but improve test evidence rather than remove behavior coverage.
- **Risk**: current uncommitted deletion may remove useful coverage; reconsider before commit.
- **Partial**: finding is partly correct; preserve the caveat in the row.

## Scope B

| ID  | Verdict                        | Conclusion and evidence                                                                                                                                                                                                             |
| --- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B15 | Partial                        | Store assertion is meaningful: `addPhoto` resets `done_adding_photos`, and `useNoPhotosPrompt` uses that flag to decide whether to prompt. Test name overstates its UI coverage; retain it or upgrade to a rendered prompt journey. |
| B17 | Keep with paired-change caveat | `storage.rules` still permits the legacy-extension patch branch. Do not remove its test alone; remove rule and test together only after confirming no live legacy objects require the branch.                                       |
| B18 | Keep                           | This is production reconciliation, not merely greenfield setup. Admission calls `listStored` on each attempt; `admit` counts stored metadata missing from the ledger. The pre-ledger test guards that recovery/accounting path.     |

## Scope C

| ID  | Verdict             | Conclusion and evidence                                                                                                                                                                                                                                                           |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C04 | Partial             | Test pins the configured bound, not real-world framing usability. Its comment says 10dp is the shipped value, not a measured target. Keep only if this is an intended invariant; a device check is needed to validate usability.                                                  |
| C08 | Keep                | `collapse.test.ts` explicitly rejects the prior `0.62 * diameter` regression from #202. The dock test checks the rendered outcome; both are useful unit and component evidence.                                                                                                   |
| C10 | Keep                | The tests cover pure worklet math, including degenerate size, zoom direction, boundary clamp, and re-clamping after zoom. They are not merely a single formula assertion; removing the whole block loses #204 coverage.                                                           |
| C12 | Keep                | The provider-to-flag mapping table does not pin intended release defaults. The default test protects the current Google-enabled / Apple-and-Facebook-disabled release gate.                                                                                                       |
| C14 | Keep                | Prior verification traced this loud error to commit `98017bcb`, which fixed a real silent emulator-connection failure. Developer-facing failure guidance is useful.                                                                                                               |
| C15 | Keep                | `toAuthUser` normalizes Firebase user shape. The test verifies the public adapter contract, not only SDK argument forwarding; cited Auth-stub flows do not replace this mapping assertion.                                                                                        |
| C16 | Keep                | This is the only direct test of choosing `verifyBeforeUpdateEmail` rather than an immediate update. That distinction is security-relevant.                                                                                                                                        |
| C17 | Keep                | Rejection propagation is explicit provider behavior. Prior search found no settings-flow test for failed sign-out; do not rely on success-path flow coverage.                                                                                                                     |
| C18 | Keep                | `NOT_SIGNED_IN` is an explicit provider error contract. A sign-out can race an async action even if screens normally require an account.                                                                                                                                          |
| C19 | Partial             | Signed-out `emailVerified === false` is fail-closed behavior used by account gates; the link-password test does not cover a null user. Two getter tests may be combined, but deleting both removes this contract.                                                                 |
| C20 | Partial             | `reported` is unused and should go. The no-op when signed out, especially no SDK reload after a sign-out race, remains useful; trim dead setup rather than remove the case.                                                                                                       |
| C21 | Keep                | `flow.authAttempt` pushes Registration directly; it does not tap the Create-account link. The screen test uniquely covers that link wiring.                                                                                                                                       |
| C23 | Reject; stale claim | Current `SignInScreen.test.tsx` has one federated-success case; the other cited success case is email/password, a distinct auth path. Keep federated coverage.                                                                                                                    |
| C27 | Partial             | Revoke tails share dialog and pending-connection outcome, but contexts differ: nested member privacy settings versus sharing-management/outbox with Organizations disabled. Keep route-entry coverage; trim only repeated assertions if a replacement still guards both contexts. |
| C28 | Reject              | No evaluation after a successful reload and a rejected/offline reload exercise different branches. Same fallback result does not make these failure paths duplicates.                                                                                                             |
| C30 | Partial             | Missing `flow.` names / `Flow:` blocks are convention debt for actual user journeys. Not every listed component or hook model test is a user-flow test. Classify each file; rename/document true journeys when next edited.                                                       |

## Scope D

| ID  | Verdict | Conclusion and evidence                                                                                                                                                                                                                                                           |
| --- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Partial | The hook test drives real flash-cycle and camera-flip actions; these are user-visible controls, not only mock-argument checks. The model mirrors a small cycle, but removing the file loses fallback-camera behavior coverage. Keep while `LegacyCameraScreen` remains supported. |
| D2  | Reject  | Test seeds stale `camera_disable_low_light_boost`; current hook intentionally derives boost from device support. If stale persisted settings start affecting the feature again, this test fails. That is useful compatibility coverage.                                           |
| D5  | Partial | Normal route gating redirects library drafts away from Camera, but `persistCapturedPhoto` also guards an in-flight capture after source changes. Keep as a defensive stale-async-state invariant unless lifecycle guarantees rule that out.                                       |
| D7  | Keep    | Status icons communicate distinct meanings; swapping Submitted/Failed/other status glyphs is a user-facing semantic regression, not merely cosmetic.                                                                                                                              |
| D18 | Partial | Subscribe state is covered in `flow.communications`; absent Save-button and `router.back` assertions are stale. Keep the Preferences switch/store assertion; trim the unrelated Subscribe half and vacuous assertions.                                                            |
| D20 | Partial | Added focused coverage of `createFirebaseAuthProvider` linking a password, reloading Firebase user state, and publishing the updated account. The screen flow still uses Jest's dev Auth stub; native Firebase Auth emulator integration remains unverified.                      |

## Scope E

| ID  | Verdict                   | Conclusion and evidence                                                                                                                                                                                                                                 |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E03 | Partial; partly addressed | Current test uses only font scale 2, removing redundant 1x/3x repetitions. Model coverage does not prove rendered-control press wiring, so keep one selection interaction; the remaining press is not uniquely a font-scale test.                       |
| E04 | Partial                   | Test now claims renderer evidence only: options render in a horizontal track at 2x font scale. Jest does not measure native reachability; device validation remains unverified.                                                                         |
| E06 | Partial                   | ButtonRow test uniquely changes measured width and checks stacking. Child button tests cover basic presses, but row reflow can affect action wiring. Keep narrow/wide layout checks; trim callbacks only if each action remains verified after reflow.  |
| E07 | Partial                   | The 360dp three-compact-button case is the only direct NAV-4 layout guard for Annotate. The threshold expression overlaps other cases, but the three-button width/layout context is distinct. Keep one compact-row assertion at baseline and threshold. |
| E10 | Partial                   | Monotonicity is a real property, but this exact pair adds limited signal beside pinned formula examples. Keep only if increasing buffer is an intended independent invariant; otherwise trim.                                                           |
| E13 | Risk; already removed     | Denied permission must remain idle and must not start a watcher. The remaining no-prompt half does not explicitly assert `watchPositionAsync` was not called. Restore that assertion/case or add it to the remaining test.                              |
| E15 | Partial                   | Both cases call the same reset handler, but restored and in-session drafts have different notice/Finish affordances. Keep assertions for both notice states; consolidate duplicate reset-dialog assertions if desired.                                  |
| E16 | Keep                      | Home’s Take Photos, Upload Photos, and New Sighting wiring is unique. Hook pass-through tests do not prove Home buttons choose the correct entry point.                                                                                                 |
| E20 | Risk; already removed     | This uniquely writes a mode, reloads the config module, and verifies persisted startup selection. Startup tests seed storage directly and do not prove write-then-cold-start persistence. Restore or combine the full write/reload journey.             |
| E21 | Keep                      | A downgrade can leave a stored mode unknown to this app version. The invalid-value fallback is a real persistence-compatibility case.                                                                                                                   |
| E22 | Keep                      | `routeAfterDeviceConsent` orchestration for signed-in accounts is not covered by `nextFirstRunRoute` alone. The unnamed-account case verifies the route decision in this consent-reaccept flow.                                                         |
| E24 | Keep                      | Same-user epoch increase and switching to a different user are distinct identity transitions. Epoch test also checks repeated synchronization is idempotent; it is not duplicated by the user-switch case.                                              |
| E26 | Risk; already removed     | Callers pass `user?.email ?? ''` to `maskEmail`, so the fallback branch is reachable for accounts with no email. Keep a test for empty/malformed input; the claim that UI inputs are always valid is unsupported.                                       |

## Highest-priority review notes

- Reconsider uncommitted deletions **E13, E20, E26**: each removes unique behavior evidence identified above.
- No claims here authorize committing or pushing the broader dirty worktree.

## Validation after test cleanup

- Initial test-cleanup batch: targeted Jest run passed **6 suites / 41 tests**.
- Trim cleanup: targeted Jest run passed **3 suites / 12 tests**.
- `npm run typecheck`: passed after both cleanup batches.
- Targeted Prettier check and `git diff --check`: passed after Trim cleanup.
- Rewrite follow-up: `npm test -- --runInBand __tests__/RootLayout.startup.test.tsx src/features/organizations/lib/__tests__/Organizations.test.ts src/features/organizations/sharing/lib/__tests__/flow.submissionSharing.test.tsx src/features/history/screens/feralReports/__tests__/FeralReportsScreen.test.tsx src/features/history/components/__tests__/SightingsMap.empty.test.tsx src/features/auth/lib/__tests__/firebaseAuthProvider.switch.test.ts src/features/settings/screens/settings/__tests__/flow.providerSwitch.test.tsx src/shared/ui/atoms/__tests__/SegmentedControl.reflow.test.tsx src/shared/config/__tests__/tabIcons.invariant.test.ts` passed **9 suites / 63 tests**.
- Rewrite follow-up `npm run typecheck`: passed.
- Rewrite follow-up `npx prettier --check` on the nine changed test files and `git diff --check`: passed.
