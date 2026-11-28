# issue-495-logbox-preload device drive

- Commit: 41ada3828f244344e2515456d2e041da30f6e80d
- Branch: issue-495-logbox-preload
- Device: Pixel 7 (2A151FDH200HY4), debug build via Metro port 8084, live Firebase backend
- Account: new Google sign-in, uid HNXMm4zRkuQedKMMnF9iIiNyIZ72 (throwaway; delete it)

| Claim (commit 3ccc5a26)                                                      | Result       | Evidence                                                                                                                                                    |
| ---------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A: failed consent read settles on defaults, opens /intro-flow                | Pass         | Corrupted consent-store to `{corrupt`. Logcat: `[consent] could not read saved consent`, then `[nav] /`, `[nav] /intro-flow`. Screen: "Every feral counts". |
| B2: relaunch with unanswered analytics step opens the step with no nav error | Pass         | Nav: `/` then `/analytics-consent`. No PRELOAD or "was not handled" in logcat.                                                                              |
| B3: last step pops back to the tabs                                          | Pass         | Continue -> nav `/` only, tabs shown. Back left the app; no stacked step.                                                                                   |
| B1: email opt-in step                                                        | Not testable | FEATURE_FLAGS.emailUpdates is false (src/shared/config/constants.ts:36).                                                                                    |

Limits: Back is blocked on the step, so "tabs mounted under the pushed step" is inferred, not seen. No run of the pre-fix code.
