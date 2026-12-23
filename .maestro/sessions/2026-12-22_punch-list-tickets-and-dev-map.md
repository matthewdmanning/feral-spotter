# Session: punch list tickets and the dev Map picker

Date: 2026-12-22

The env file and secrets work from this session is in `2026-12-22_secrets-env-files.md`. It is not repeated here.

## Commands Run

- Dev build installed on the Pixel 7 (`APP_VARIANT=dev`). The Map picker drew no tiles. Fixed with a dev-only Maps key and a clean prebuild. The user confirmed streets and places show.
- `/to-tickets` on `2026-12-22_punchlist.md`. Four top-level scopes with sub-issues, published after two review rounds.
- Blocking edges reassessed twice. Bodies of #581, #590 and #604 rewritten.
- `/handoff`: an implementation plan for a cloud session, using subagents.
- `/recap` and `/capture` (secrets, env files).
- Skill settings: `agent-workflow` and `teach-maestro` made model-invocable.

## Decisions

- No umbrella issue. Four top-level issues, one Sonnet subagent each: #595 (Account and Annotation), #596 (Cat Observation), #597 (Manage Photos and Finished), #598 (Location).
- #613 (Owned / Domesticated) stays open and outside every agent scope. It waits for user feedback.
- One Manage Photos slice (#610), not two. It is reachable from almost any point after photos exist. Removing a camera photo deletes its file. Removing a Library pick never touches the device library.
- #605 replaces #586's Pictures copy. #586 got a comment, not an edit.
- #609 has no blockers. `CatForm` is data-driven, so the dropdown layout can land in any order with #605, #607, #608 and #610.
- Live gates: #604 → #610, #590 → #581, #419 → #612.
- #581 owns the user's flow after Finished. #590 owns the saved upload queue.
- #604 covers leaving Box Annotation from every entry point.
- #612 is behind a feature flag. It must cite Google's Maps Platform docs.
- #611 covers both a revoked app permission and Location turned off for the whole device.
- New rule: define the user journeys (XState) and verify each issue's claims before dispatching subagents. Saved to memory.

## Files Changed

- `.claude/settings.local.json`: removed the `user-invocable-only` overrides for `agent-workflow` and `teach-maestro`.
- `C:\Users\mattm\AppData\Local\Temp\claude\s\645813836448\scratchpad\plan-for-review.md` (outside the repo): the cloud handoff plan.
- GitHub: issues #595–#613 created. #581, #590 and #604 edited. Comments on #419 and #586.

## Open Issues

- The local changes are not pushed. Branch not chosen: a new `fix-env-pull-keep-secrets` or `issue-582-586-test-drive-punchlist`.
- The cloud handoff plan is on the local disk only. The cloud session cannot read it.
- #608's claim that only three fields have an Unknown/Unsure button looks wrong. `attributes.ts` gives sex an explicit Unknown option.
- #419 needs a release-build check on a device.
- The Map picker lets the user save a location while no tiles load. Possible addition to #419.
- `2026-12-22_punchlist.md` and `backups/` are untracked at the repo root.

## Next Steps

1. Choose the branch, commit and push. Load `git-workflow` first.
2. Paste `plan-for-review.md` into the cloud session.
3. In the cloud session, run step 1 of the plan before dispatching `code-writer` agents: journey models and claim checks for #604, #610, #581/#590, #611 and #599/#600.
4. Drive a release build on the Pixel 7 to close or narrow #419.
