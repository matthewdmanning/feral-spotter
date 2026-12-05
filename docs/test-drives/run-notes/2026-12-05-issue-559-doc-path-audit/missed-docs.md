# Missed docs: issue #559 baseline runs

Analysis written on 2026-12-05.

## Method

1. For each task, I listed the docs a well-informed agent should open:
   - the index entries that match the task
   - the docs the agent definition names
   - the area's ADRs, implementation notes and screen docs
   - prior audits of the same lens
2. I searched every tool input in each run transcript for each doc's file name. A hit means the agent read it or at least named it, so the counts below are upper bounds.

## Missed in all 3 runs

| Agent                    | Doc not opened                                                                                                                                                                                                     | Why it was needed                                                          | Cause                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| all 5 review lenses      | `docs/reviews/2026-11-24-code-audit-<lens>.md` and `docs/implementations/2026-11-24-fix-audit-<lens>.md`                                                                                                           | These show what was already found and fixed, which avoids repeat findings. | Only aesthetics points at older reviews, and only at `*review-ui-ux.md`, which no run opened. The protocol never names prior audits. |
| review-navigation-ui     | `docs/references/mobile-ux-layout-best-practices.md`                                                                                                                                                               | The definition names it for layout judgments.                              | The definition gave a broken path, `docs/agents/ui-ux/reference/...`.                                                                |
| review-mvvm              | `docs/adr/0008-firestore-for-organizations.md`                                                                                                                                                                     | The task was organizations code.                                           | The definition named only ADR 0006, which all 3 runs read and 2 called not relevant.                                                 |
| review-mvvm              | `2026-11-07-feat-organizations.md`, `2026-11-09-feat-organization-membership.md`, `2026-11-09-feat-organization-sharing.md`                                                                                        | These notes give the intended layer split for the code under review.       | No pointer leads to implementation notes. They can be found only by listing the folder.                                              |
| review-logic             | `docs/agents/ui-ux/current-state/photo-library-consent.md`, `2026-08-11-249-photo-library-consent-gate.md`, `2026-08-03-camera-146-limited-access-opens-picker.md`, `2026-08-10-243-permissions-expo-migration.md` | The #411 picker bug sits in this permission and picker flow.               | Same cause as above. The runs found only the camera sprint note, through `grep 411`.                                                 |
| review-logic             | `docs/agents/testing.md`, any ADR                                                                                                                                                                                  | The protocol requires `testing.md` for the test half.                      | The protocol's "Read only what your profile lists, plus" wording read as optional.                                                   |
| review-aesthetics-tokens | `docs/implementations/2026-11-30-reorg-settings.md` (on the branch), decision records `account-deletion.md`, `user-data-deletion.md` and `sign-in-method.md`                                                       | The task reviewed the reorganized Settings screens.                        | No pointer leads to the branch's note. The runs listed `current-state/` and found none for Settings.                                 |
| review-aesthetics-tokens | `testing.md`, `domain.md`                                                                                                                                                                                          | Both are protocol required reading.                                        | Same optional-reading wording.                                                                                                       |
| review-duplication       | `docs/code_standards/CODE_QUALITY.md`, `domain.md`                                                                                                                                                                 | The definition and protocol name them.                                     | Same optional-reading wording.                                                                                                       |
| pr-reviewer              | `docs/references/consent-timing-best-practices.md`, ADR 0008, `2026-11-25-consent-records.md`                                                                                                                      | PR #547 changes consent and organizations.                                 | The definition says to follow the index "for the files in the diff", but the index is worded by task, not by file.                   |
| code-writer              | `2026-11-29-feat-537-delete-sightings.md`, decision records                                                                                                                                                        | The delete-sightings feature changed the same Sighting detail screen.      | No pointer to notes by screen. All 3 runs found only the history note.                                                               |
| test-runner              | `output-conventions.md`                                                                                                                                                                                            | The index names it for console commands in a reply. Minor.                 | Listed in the definition, but the runs did not see their reports as replies.                                                         |

## Read in only 1 of 3 runs

- **code-writer:** `CODE_QUALITY.md`, `COMBINED_STYLE_GUIDE.md` and `PROJECT_STRUCTURE.md`. All 3 runs created a new component file, and the definition requires all three files for any code or a new file.
- **pr-reviewer:** `backend.md`, ADR 0009 and `domain.md`.

## Read but not needed

- **test-runner:** `domain.md`, all 3 runs. The definition said "Always".
- **review-mvvm:**
  - ADR 0006 in 2 of 3 runs.
  - `.claude/useeffect-audit.md` in 3 of 3 runs. It is a 2026-07 snapshot of old paths.

## Fixes made

| File                                           | Change                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/agents/code-review-protocol.md`          | Adds a target-branch rule (`git show origin/<branch>:<path>`). Makes the required reading mandatory and adds an `Area records` section covering ADRs, implementation notes, screen docs and prior audits. The report gets a `Docs read` section. |
| `review-navigation-ui.md`                      | Fixes the reference path. Adds the feature's implementation note.                                                                                                                                                                                |
| `review-aesthetics-tokens.md`                  | Adds the prior code audit and its fix note. Replaces `UI_COPY.md`, which only points to the copy section of `ui-ux-standards.md`.                                                                                                                |
| `review-mvvm.md`                               | Reads ADR 0006 only for Draft Submission code, plus the ADR for each area in scope. Drops `useeffect-audit.md`. Adds implementation notes.                                                                                                       |
| `review-logic.md`                              | Adds the consent-records ADR area. Adds the issue's implementation and run notes, and the screen's current-state file.                                                                                                                           |
| `pr-reviewer.md`                               | Adds a `gh api` fallback for the GraphQL 403. Diffs and reads the PR without switching branch. Matches index entries by topic and adds area records. Runs `review-checks.mjs` only when the PR branch is checked out. Adds `Docs read`.          |
| `code-writer.md`                               | Adds an area-records step and a `Docs read` line. The line-ending rule now covers Linux cloud sessions. A folder limit no longer overrides the `text.ts` copy owner.                                                                             |
| `test-runner.md`                               | Reads `domain.md` only to diagnose or evaluate a test.                                                                                                                                                                                           |
| `.claude/skills/agent-doc-path-audit/SKILL.md` | The corrected audit skill. See below.                                                                                                                                                                                                            |

## Skill corrections

- **Reset step:** stage with an exclude pathspec. A plain `git add -A` stages the untracked audit agents, and the reset then deletes them.
- **Cloud marker:** write `*`.
- **Agent loading:** wait until the audit agent types load, and never substitute the original agent.
- **Run end:** detect it from `"finished":true` in the meta file. Add the agent type to `--match`.
- **Failed runs:** a recovery step for killed or stopped runs. Also a capacity check before 24 runs.
- **Saving outputs:** save them before cleanup, because a cloud container is deleted with its session.
- **Judging:** count shell doc reads as doc reads.
- **New step:** "Find missed docs", with a `Missed docs` record line and a table column.

## Not changed

- **`extract_doc_paths.py`:** it still tags shell doc reads as `[shell]`. The issue requires the tools to match its sources, so the fix belongs in a follow-up.
- **The audit hook and the code-writer prettier command:** the hook blocks `node node_modules/prettier/bin/prettier.cjs` during audits. `npm run format` covers only committed changes, so it is no substitute.
- **`.codex/agents/*.toml`:** they still name `UI_COPY.md`. They were not measured.
- **`test-runner.md` `skills:` list:** it names `debug`, `run` and `ponytail:ponytail`. Their presence was not checked from the cloud session.
