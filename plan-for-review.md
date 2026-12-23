# Handoff: implement the 2026-12-22 punch list with subagents (cloud session)

## Status

- The env tooling and session records are pushed on this branch (`02378c94`, and the commit that adds this file).
- `2026-12-22_punchlist.md` was not committed. The issues hold its content.
- Open this file from the repo root to start.

## Context

- Branch: `issue-582-586-test-drive-punchlist`. Base: `main`.
- Four top-level scopes, one Sonnet subagent each. Read each issue and its sub-issues with `gh issue view <n> --comments`:
  - #595 Account settings sync and Annotation fixes: #599, #600, #601, #602, #603, #604.
  - #596 Cat Observation form fixes and redesign: #605, #606, #607, #608, #609.
  - #597 Manage Photos and the Finished flow: #610, #581, #590.
  - #598 Location: Map picker, permissions and place search: #419, #611, #612.
- Out of scope: #613 (Owned / Domesticated). It waits for a product decision. No agent touches it.
- Blocking edges are native GitHub dependencies. Live gates: #604 → #610, #590 → #581, #419 → #612. #609 has no blockers.
- Already done: the dev build's Map picker draws tiles (new Maps key for `.dev`). #419 still needs a release-build check on a device.

## Step 1: define journeys and verify claims (main agent, before any dispatch)

- Rule from the user: define the user journeys and verify each issue's claimed behavior before sending out subagents.
- Write XState models only for stateful flows these issues change. Follow `docs/agents/testing.md`. Use `getPathsFromEvents` for real journeys.
- Journeys and the existing model to start from:
  - Leave Box Annotation from every entry point (#604): `flow.annotatePassCarouselNav.model.test.ts`.
  - Manage Photos (#610): `CatObservations.addPhotos.model.test.tsx`, `CreateScreen.addMorePhotosAction.model.test.tsx`.
  - Finished → upload queue → reset (#581, #590): `CreateScreen.backPrompt.model.test.tsx`.
  - Location access lost, app permission and device-wide (#611): `LocationPicker.model.test.tsx`, `CameraScreen.permissionGate.model.test.tsx`, `liveFix.model.test.ts`.
  - Sign-in restores choices (#599, #600): `flow.entryGate.model.test.tsx`.
- Check each issue's "today" claim against code. Mark it confirmed, contradicted or needs a device drive.
- Known doubt: #608 says only three fields have an Unknown/Unsure button, but `attributes.ts` gives sex an explicit Unknown option.
- Comment the verdicts on each issue. Do not edit acceptance criteria without the user.
- Stop and report to the user before step 2.

## Step 2: dispatch four subagents

- Use the `code-writer` agent type with `model: sonnet`. Never a general-purpose agent.
- One agent per scope. Hand each its top-level issue number and its step 1 journey model.
- Order: start #595 first, and tell it to finish #604 first. #597 starts #590 first and #610 after #604 closes.
- The agents share one working tree. Ask the user before running them in parallel or adding worktrees.
- Each agent follows the routing in `docs/agents/project_instructions.md` and the slice's acceptance criteria.
- #612: read Google Maps Platform docs first (Context7, then Google) and cite them. The feature sits behind a new `FEATURE_FLAGS` entry, off by default.

## Step 3: integrate and report

- Run lint, format, `tsc` and Jest (`npm test`). Skip device, emulator, rules and Android tests: `CLAUDE_CODE_REMOTE` is true, and CI covers rules and Android unit tests.
- Append dated entries to the implementation notes (`docs/agents/documentation.md`).
- Mark device-only checks "needs test drive". Do not call them fixed.
- Commit and open PRs only when the user asks. Load `git-workflow` first. Confirm the gitleaks pre-commit hook.

## Suggested skills

- `git-workflow` before any git operation.
- `claude_ai_Context7:context7-mcp` for library docs: expo-maps, expo-location, Places APIs.
- `firebase-auth-basics` and `firebase-firestore` for #599 and #600.
- `workflow-authoring` only if the user asks for a Workflow instead of separate agents.

## Redactions

- No keys, tokens or locations are in this file. Secret detail lives in the git-ignored `.agents/secrets.md`, which the cloud session cannot see.
