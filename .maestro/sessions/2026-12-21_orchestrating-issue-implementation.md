# Session: orchestrating issue implementation

Date: 2026-12-21

## Commands Run

- Orchestrated #581–#586 with 3 Sonnet `code-writer` agents, one per slice, run in
  sequence in the main tree (no worktrees). Then 1 Sonnet `pr-reviewer` on the combined diff.
- `device-driver` drive: 4 runs, all BLOCKED before any check ran.
- /handoff → `%TEMP%\2026-12-21-issue-582-586-handoff.md`
- /recap → found no session files; summarized decisions.jsonl.

## Decisions

- Slices: #581+#582 (submit, Sighting Details), #583+#584+#586 (Cat Observations), #585 (annotate).
  Ran in sequence because worktrees need permission and parallel agents in one tree collide.
- Reused agents via SendMessage for follow-ups to stay within the 3-agent cap.
- #581 split to design issue #590. The code-writer reported that the upload queue is in
  memory and tied to the open draft. I confirmed it before splitting.
- #582 "Sightings font tokens": interpreted as the Sightings tab textVariants. No change was needed.
- #583 coverage: XState model test, checked against the original code. It fails on `main` and
  fails when either return fix is reverted. That validated the test, not just the fix.
- `report_injured`: removed the dead field with a zustand persist `version: 1` migration,
  not left as drift.
- One branch per slice, combined with `--no-ff` merges. One commit per issue where possible, each
  tagged `Refs #N`.
- Device build: dev flavor (`APP_VARIANT=dev`) so it installs beside the release app.

## Files Changed

- Branch `issue-582-586-test-drive-punchlist`, pushed. Draft PR #591. Commits `415c5e2f`…`6bbda9b0`.
- `.claude/agents/device-driver.md`: "Standing permission" section (uncommitted).
- `docs/scratchpad/2026-12-21-issue-582-586-test-drive-punchlist.md`: drive handoff.
- `.claude/settings.local.json`: allow rules for drive scripts and `adb shell input`.
- `~/.claude/settings.json`: `autoMode.allow` entry for drive taps on auth and permission screens.
- GitHub `development` env var `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` fixed; `.env.development.local` re-pulled.
- Issue #590 filed.

## Open Issues

- No device drive has run, so #582, #583, #585 and #586 are unverified on a device.
- Drive blockers met, in order: auto mode blocked an Android permission tap, the consent screen,
  auto mode blocked the Google account chooser ("Undermining Oversight"), then Google
  `DEVELOPER_ERROR`. The web client ID was the production one. It is now fixed but untested.
- The `device-driver` stops at every consent or auth step. Each stop cost a round trip with the user.
- Code-writer agents twice left stray background Python REPLs. One `taskkill` was blocked by auto mode.
- Generated `android/` is the dev flavor. A release build needs `prebuild --clean` without `APP_VARIANT`.
- `posthogClient.test.ts` times out under a full Jest load. It passes alone.

## Next Steps

1. The user signs in with Google on `feral-spotter (dev)`. Confirm `DEVELOPER_ERROR` is gone.
2. Re-run the `device-driver` with the scratchpad handoff. Write the report under `docs/test-drives/`.
3. If the drive passes, mark PR #591 ready for review.
4. Run /fortify on the `device-driver`: add a preflight that the app is signed in and past onboarding,
   so it fails fast with one ask instead of four.
5. Add "never start background processes" to `.claude/agents/code-writer.md`.
