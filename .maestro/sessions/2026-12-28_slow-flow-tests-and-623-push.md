# Session: slow flow tests and issue-623 push

Date: 2026-12-28

Branch: `issue-623-embed-photo-metadata`

## Commands Run

- push request → two pre-push Jest failures, both load timeouts
- `--maxWorkers=50%` trial → all 82 suites, 444 tests passed with the five slow blocks unskipped
- profiling of `flow.settingsBack.test.tsx` → first render is the cost
- stub trial → stubbing three screens cut the test body by only about 8%
- slow-test opt-in → `describeSlow`/`itSlow`, `npm run test:slow`
- `testing.md` rule → added
- memory → cherry-pick reminder saved
- `/capture` → this file

## Decisions

- Plain `jest` runs (`npm test`, pre-push, CI) skip the five slow flow-test blocks. The user runs them with `npm run test:slow`. Rationale: they pass alone but overrun Jest's 5 s limit under parallel load, and stubbing didn't fix it.
- Opt-in uses a separate config (`jest.slow.config.js`, `globals.RUN_SLOW_TESTS`, 60 s timeout). This follows the `jest.rules.config.js` precedent; Jest has no built-in test tags.
- Reverted the screen stubs in `flow.settingsBack.test.tsx`. Real screens are the better check now that the test runs only on request.
- Didn't change the pre-push hook's `--maxWorkers`.
- Rule: agents don't run `test:slow` unless the user asks.

## Findings

- Settings Back test body alone: about 1.0 s warm and 1.7 s with a cold cache (first render 577 ms warm, 1225 ms cold). A repeat render takes about 0.5 s.
- About 22 s of the file's 23 s is module import, before the timeout clock starts.
- `renderRouter` installs fake timers, so `performance.now` lies after render. Time with a `process.hrtime.bigint` captured at module load.
- Stubbing Account, Privacy and Organization Sharing: test body −8%, file load −23% (26 s → 20 s), cold run 159 s → 136 s.

## Files Changed

- `src/test-utils/slowTests.ts` — new; `describeSlow`/`itSlow`
- `jest.slow.config.js` — new; opt-in config
- `package.json` — added the `test:slow` script
- `CatObservations.addPhotos.model.test.tsx`, `flow.catObservationForm.model.test.tsx`, `flow.managePhotos.model.test.tsx` (2 blocks), `flow.settingsBack.test.tsx` (1 `it`) — now use `describeSlow`/`itSlow`
- `docs/agents/testing.md` — added a "Slow tests" section

Commits pushed: `28654fdc`, `0ed606c4`, `936640f6` (origin now at `936640f6`).

## Open Issues

- Other branches lack these commits. Cherry-pick `e30f398a`, `28654fdc`, `0ed606c4`, `936640f6` in order until issue-623 is on main (saved in memory).
- #634 (real limits for slow tests) is still open. These tests are now opt-in, so it may need re-scoping.
- The #623 PR isn't open yet.
- GitHub reports 57 Dependabot alerts on main (2 critical).

## Next Steps

1. Open the #623 PR from `issue-623-embed-photo-metadata`. Run `git fetch origin main:main` and `git rebase main` first.
2. Update or close #634 to match the opt-in approach.
3. Cherry-pick the four slow-test commits into any branch merged before #623 lands.
4. Run `npm run test:slow` before merging changes to Cat Observations, Manage Photos or Settings flows.
