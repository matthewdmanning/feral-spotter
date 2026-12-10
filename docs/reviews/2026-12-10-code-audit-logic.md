# Code audit — logic

Reviewed 2026-12-10 on `updated-privacy` at `41a47207` against `origin/main` at `cc396752`. Scope: consent Functions, account consent, permission observation, draft send, and account deletion.

## Summary

- No independent P1 or P2 consent/permission finding remained after tracing the reachable request flow.
- The duplicate decline retry path in SPEC-1 is confirmed by the draft send, failure, and mutation receipt code; it is handed off below to avoid a duplicate finding.
- Static review only; no tests or emulator were run.

## Findings

None in this scoped review.

## Test findings

No standalone test finding. The observation ownership test awaits successful flushing (`src/features/auth/lib/__tests__/accountConsent.test.ts:365-416`); existing consent send tests exercise the shared retry path with choices. A separate observation retry test would be coverage without a demonstrated likely failure.

## Handoffs

- `spec / organizations`: SPEC-1 is confirmed. `sendDraft` enqueues declines and then awaits the cache write (`src/features/draft-submission/lib/send.ts:258-262`); `submitDraft` leaves the draft for retry if that write or later completion fails (`src/features/draft-submission/lib/draft.ts:306-327`). Only grants are deduplicated in `enqueue` (`src/features/organizations/hooks/useOrganizationSharingStore.ts:163-175`), so retry gives the same decline a new UUID. The server's receipt key is that UUID (`functions/src/organizations/store.ts:207-216`). The sharing test covers only one send and does not await this failed-send/retry sequence (`src/features/organizations/hooks/__tests__/organizationSubmission.test.tsx:77-187`).

## Not reviewed

- Native Kotlin/Swift and generated `android/`/`ios/` code are outside this lens.
- Device and Firebase emulator behavior were not exercised; Findings are source and test-read evidence only.
- Organization grant and ledger semantics beyond the draft-send handoff belong to the organization review.
- The observation queue has no cap (`src/shared/consent/useConsentStore.ts:214-230`), but normal OS permission prompts are infrequent, unchanged checks are deduplicated, and the camera gate switches to Settings when `canAsk` is false (`src/features/camera-control/screens/camera/CameraChrome.tsx:67-75`). No material growth sequence was demonstrated. ADR-0009 requires unsent observations to survive sign-out, so dropping them merely to match the 50-choice cap could discard audit evidence.

## Docs read

- `docs/agents/project_instructions.md`
- `docs/agents/code-review-protocol.md`
- `docs/agents/domain.md` (Language)
- `docs/agents/testing.md`
- `docs/agents/backend.md`
- `docs/agents/documentation.md`
- `docs/PROJECT_STRUCTURE.md`
- `docs/adr/0009-firestore-consent-records.md`
- `docs/implementations/2026-11-25-consent-records.md`
- `docs/reviews/2026-11-24-code-audit-logic.md`
- `docs/reviews/2026-12-10-code-audit-spec.md`
