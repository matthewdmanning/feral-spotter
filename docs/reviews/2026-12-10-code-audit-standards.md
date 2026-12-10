# Code audit — standards

Reviewed 2026-12-10 on `updated-privacy` at `41a47207` against `origin/main` at `cc396752`. Scope: all 57 changed files in `git diff origin/main...HEAD`; commit history from `git log origin/main..HEAD --oneline`. Static source and test read only; no tests or device runs.

## Summary

- 0 P1, 0 P2 source findings; 2 P3 documentation findings.
- 1 P2 test finding: the new permission baseline test checks invocation, not a stored observation.
- Fowler smell heuristics were assessed across the changed code. The development mock's action switch, its seed data, and the separate app/server status vocabularies have concrete reasons or parity coverage; no further actionable smell was confirmed.

## Findings

### STD-1 — P3: the Organizations implementation note points to a removed scenario file

**Where:** `docs/implementations/2026-11-07-feat-organizations.md:155` · **Basis:** source · **Confidence:** confirmed
**Evidence:** `Data comes from config/organizationsMock.json`; the actual scenarios are `src/features/organizations/config/organizations-mock/*.json`, registered in `organizationsMockScenarios.ts` (same note, lines 169–170). The named path does not exist in the branch.
**Failure scenario:** a developer follows the first setup note and cannot find the file to edit.
**Fix:** correct the earlier entry or mark it superseded by the named scenarios section.

### STD-2 — P3: a modification record lacks its required purpose

**Where:** `docs/implementations/2026-11-09-feat-organization-sharing.md:101-105` · **Basis:** source · **Confidence:** confirmed
**Evidence:** `## 2026-12-02 — decline check` has `**Change** A decline now reads the organization...` but no `**Purpose:**`. `docs/agents/documentation.md` requires both Purpose and Change for every modification entry. The newer section at line 108 does not supply the reason for this separate change.
**Failure scenario:** a future maintainer cannot distinguish why the organization check was added from what it does.
**Fix:** add a one-line Purpose to this entry.

## Test findings

### STD-T-1 — P2: the baseline flow has no end-to-end assertion

**Where:** `src/features/permissions/components/__tests__/DevicePermissionRuntime.test.tsx:10-12,39` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:** `observeDevicePermissions` is replaced with `jest.fn().mockResolvedValue(undefined)`; the final assertion is only `expect(observeDevicePermissions).toHaveBeenCalledTimes(1)`. This is a useful effect-wiring check, but the test's plain-language block promises a recorded baseline. It would still pass if `observeDevicePermissions()` stopped calling every adapter. `locationPermission.test.ts` tests one adapter in isolation, while `accountConsent.test.ts` inserts observations directly into the store; neither connects v3 acceptance to a queued baseline.
**Failure scenario:** a returning signed-in user accepts disclosure v3, but no baseline is queued; the test remains green.
**Fix:** keep the effect timing check if useful, and add one integration case with the real `observeDevicePermissions`, library-provided native mocks, and the real consent store; assert a `baseline` observation is queued for that account.

## Handoffs

- `review-logic`: `src/features/permissions/lib/observeDevicePermissions.ts:8-21` swallows all four adapter failures via `Promise.allSettled`; confirm retry behavior if an OS query fails at the sign-in or foreground read.

## Not reviewed

- No runtime or physical-device verification. The report does not claim that the app, Functions, emulator seed, or changed tests pass.
- Native Kotlin/Swift and generated `android/`/`ios/` are outside the changed-file diff.
- Existing unchanged tests and earlier audit findings were not re-audited. Formatter and linter concerns were omitted by request.

## Docs read

- `docs/agents/project_instructions.md`
- `docs/agents/code-review-protocol.md`
- `docs/agents/domain.md` (Language)
- `docs/agents/documentation.md`
- `docs/agents/testing.md`
- `docs/agents/backend.md`
- `docs/agents/ui-ux-standards.md`
- `docs/PROJECT_STRUCTURE.md`
- `docs/code_standards/CODE_QUALITY.md`
- `docs/code_standards/COMBINED_STYLE_GUIDE.md`
- `docs/adr/0008-firestore-for-organizations.md`
- `docs/adr/0009-firestore-consent-records.md`
- `docs/implementations/2026-11-07-feat-organizations.md`
- `docs/implementations/2026-11-09-feat-organization-sharing.md`
- `docs/implementations/2026-11-25-consent-records.md`
- `docs/reviews/2026-11-24-code-audit-duplication.md`
- `docs/reviews/2026-12-02-ccr-84637ae6-rod45i-branch-review.md`
