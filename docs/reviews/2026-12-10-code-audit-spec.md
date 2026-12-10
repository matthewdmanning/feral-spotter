# Code audit — Spec

Reviewed 2026-12-10 on `updated-privacy` at `41a47207`, against `origin/main` at `cc396752`. Scope: all 57 files in `git diff origin/main...HEAD`; source and test reading only.

## Summary

- One P2 mismatch: retrying a partially completed Submission can create multiple immutable decline decisions for the same Sighting and organization.
- One P2 unasked scope change: `.gitignore` now hides new files under the project's tracked standalone Android app directory.
- The added sharing test checks one successful send, so it does not catch the duplicate decision path. No tests were run for this read-only review.
- Issue #548's mock requirements are covered at source level, but its device-screen completion criterion remains unverified; PR #550 explicitly reports no device drive.

## Issue requirements checked

[Issue #548](https://github.com/matthewdmanning/feral-spotter/issues/548) requires configurable mock data, every app request, injectable errors, unchanged token/status handling, a release-build guard, guide steps, and a development screen showing that data. The mock dispatch in `src/features/organizations/lib/organizationsMock.ts:140-261`, named JSON scenarios, `src/features/organizations/lib/api.ts:68-95`, and `docs/agents/test-driving.md:45-97` cover the source-level requirements. Its screen-on-device criterion is still unverified: [PR #550](https://github.com/matthewdmanning/feral-spotter/pull/550) reports no manual device/emulator test. PR #550 is a merged pull request, not a separate issue specification. The consent and sharing findings below are measured against ADR-0009 and the sharing implementation note, respectively, not against #548.

## Findings

### SPEC-1 — P2: Resending a partially completed Submission duplicates decline decisions

**Where:** `src/features/organizations/hooks/useOrganizationSharingStore.ts:173` · **Basis:** source, test-read · **Confidence:** confirmed

**Evidence:** `const duplicate = action.action === 'grant' && ...` limits pair deduplication to grants. `sendDraft` queues declines at `src/features/draft-submission/lib/send.ts:258`, then performs another awaited cache write at line 260. `submitDraft` catches a failure and leaves the draft for retry (`src/features/draft-submission/lib/draft.ts:314-327`). Retrying queues another decline with a fresh `mutationId`; the server's immutable receipt is keyed by that mutation ID (`functions/src/organizations/store.ts:210-215,245`). The sharing implementation note says a retried mutation creates one entry (`docs/implementations/2026-11-09-feat-organization-sharing.md:88-95`) and that the decline belongs to the Sighting (`:107-119`).

**Failure scenario:** User selects “Don't share this sighting,” sends it, and the cache write or completion step fails after the decline is queued. Tapping Send again queues a second decline for the same Submission and organization. Both may sync, creating two historical decisions for one choice.

**Fix:** Deduplicate pending declines by `organizationId` and `submissionId` in the existing `enqueue` method; keep the first mutation ID for retries. Also consider the acknowledged case if resending the same completed cloud Submission can occur after a local failure.

### SPEC-2 — P2: Ignore rule hides new standalone app files

**Where:** `.gitignore:8` · **Basis:** source · **Confidence:** confirmed

**Evidence:** The new rule is `apps/`. `docs/PROJECT_STRUCTURE.md:126-139` assigns fully native apps to `apps/`; `git ls-files apps` lists the existing tracked `apps/feral-camera-android` project. Git continues to track those files but ignores any newly created files beneath the directory. This change is unrelated to consent, sharing history, or the mock and emulator seed work described in this branch's implementation notes.

**Failure scenario:** A developer adds a native app source or resource file, then `git status` omits it and a normal stage does not include it.

**Fix:** Remove the directory-wide rule and ignore only generated files inside the app, using its existing app-local `.gitignore`.

## Test findings

### SPEC-T-1 — P2: Sharing test misses a retry after the decline is queued

**Where:** `src/features/organizations/hooks/__tests__/organizationSubmission.test.tsx:77-187` · **Basis:** test-read · **Confidence:** confirmed

**Evidence:** The new assertion checks one `submitDraft()` call and one persisted decline. It would still pass if `enqueue` created a second decline after a post-queue failure and retry, as in SPEC-1.

**Fix:** Add one focused retry case that fails after the decline is persisted, retries the same Submission, and asserts one pending or server receipt for the organization and Submission pair.

## Handoffs

- None.

## Not reviewed

- Live Firebase deployment, Firestore TTL, native device behavior, and rendered mock screens. The branch's own notes mark these unverified. No tests were run.

## Docs read

- `docs/agents/project_instructions.md`
- `docs/agents/code-review-protocol.md`
- `docs/agents/domain.md`
- `docs/agents/testing.md`
- `docs/agents/documentation.md`
- `docs/PROJECT_STRUCTURE.md`
- `docs/adr/0008-firestore-for-organizations.md`
- `docs/adr/0009-firestore-consent-records.md`
- `docs/planning/organization-membership-and-sharing.md`
- `docs/implementations/2026-11-07-feat-organizations.md`
- `docs/implementations/2026-11-09-feat-organization-sharing.md`
- `docs/implementations/2026-11-25-consent-records.md`
- `docs/reviews/2026-12-02-ccr-84637ae6-rod45i-branch-review.md`
- `docs/agents/backend.md`
- `docs/agents/test-driving.md`
- `PRIVACY.md`
- GitHub issue #548, fetched through the connected GitHub integration
- GitHub pull request #550, fetched through the connected GitHub integration
