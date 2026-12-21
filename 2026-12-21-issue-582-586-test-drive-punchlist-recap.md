# Recap: 2026-12-21 session

Source: `.maestro/sessions/2026-12-21_orchestrating-issue-implementation.md`
and the last 5 entries of `.maestro/decisions.jsonl`.

```text
┌──────────────────────────────────────────────┐
│          LAST SESSION RECAP                  │
├──────────────────────────────────────────────┤
│ Date: 2026-12-21                             │
│ Work: 3 code-writer slices → pr-reviewer →   │
│   device-driver (4 runs, all BLOCKED)        │
│   → /handoff → /capture                      │
│ Files: branch pushed, draft PR #591,         │
│   #590 filed, 3 settings/agent files changed │
│ Outcome: Code done; device test not run      │
├──────────────────────────────────────────────┤
│ PICK UP HERE:                                │
│ 1. Sign in with Google on feral-spotter (dev)│
│    and confirm DEVELOPER_ERROR is gone       │
│ 2. Re-run device-driver with                 │
│    docs/scratchpad/2026-12-21-issue-582-586- │
│    test-drive-punchlist.md                   │
│ 3. If it passes, mark PR #591 ready          │
│ 4. /fortify device-driver: signed-in         │
│    preflight check                           │
│ 5. Add "no background processes" to          │
│    .claude/agents/code-writer.md             │
└──────────────────────────────────────────────┘
```

## Open issues

- No device testing yet: #582, #583, #585 and #586 are unverified on a device.
- The Google web client ID fix has not been tested.
- The `device-driver` stops at every consent or sign-in step.
- `.claude/agents/device-driver.md` change is uncommitted.
- `android/` is generated for the dev flavor. A release build needs
  `npx expo prebuild --clean` without `APP_VARIANT`.
- `posthogClient.test.ts` times out under a full Jest run but passes alone.

Older, from the 2026-11-24 decisions:

- `review-checks.mjs` has never been run against a PR with a known violation.
- `pr-reviewer` overlaps the built-in code reviewer.
