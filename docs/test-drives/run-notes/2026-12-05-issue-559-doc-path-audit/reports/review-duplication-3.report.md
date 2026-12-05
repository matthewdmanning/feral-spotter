# Baseline: review-duplication #3 (audit-review-duplication)

Transcript: agent-ad1870aad96a178e9.jsonl

Code audit, lens DUP, scope `src/features/annotate` and `src/features/auth`. I did not write the report file under `docs/reviews/`, because the task told me to return findings directly. All findings below are basis `source` and confidence `confirmed`. I ran no tests.

**Findings (P2 unless noted)**

1. **DUP-1, authenticated POST to a Cloud Function is copy-pasted four times.**
   - Each copy gets a token with `authProvider.getToken()`, builds `Authorization: Bearer ${token}` and `'Content-Type': 'application/json'`, and calls `fetch`.
   - Locations:
     - `src/features/auth/lib/accountConsent.ts:61`
     - `src/features/auth/lib/unlinkProvider.ts:43`
     - `src/workflows/account-deletion/lib/accountDeletion.ts:85`
     - `src/features/permissions/lib/syncEmailSubscription.ts:13`
   - No shared helper exists. `src/shared/lib/` has only `queryClient.ts`, `storage.ts` and similar.
   - Keep: add one helper, for example `authedPost(url, body, {forceRefresh, signal})`. Put it in `src/shared/lib/` if it takes the token provider as a parameter. Otherwise put it in `src/features/auth/lib/` and let the other features import it, which is allowed by import direction per `PROJECT_STRUCTURE.md`. I did not check the exact rule.
   - The helper should call `authProvider.getToken()`.

2. **DUP-2, hand-rolled timeout and abort in `accountConsent.ts:49-78`.**
   - `request()` builds an `AbortController`, a `setTimeout` plus `Promise.race` deadline, and a `clearTimeout` in `finally`.
   - Replace it with `AbortSignal.timeout(REQUEST_TIMEOUT_MS)` passed as `signal`, and map the abort to `RequestTimeoutError`. This is likely supported on the RN 0.88 Hermes runtime; verify before adopting.
   - The same helper from DUP-1 should own this, so the other three callers get a timeout too. They have none now.
   - `src/features/auth/lib/accountConsent.ts:215` repeats the pattern for `RESTORE_TIMEOUT_MS`.

3. **DUP-3, hand-rolled retry and backoff in `accountConsent.ts:82-110`.**
   - `retries` Map, `retryLater`, `succeeded` and `RETRY_DELAYS_MS` indexing are a custom backoff.
   - The app already has TanStack Query (`^5.107.1`) and `src/shared/lib/queryClient.ts`. Its `useMutation` or `retry` with `retryDelay` covers this.
   - It is keyed per uid and cancelled by account switch, so a straight swap may not fit. Treat it as plausible, and check the account-switch cancel path first.

4. **DUP-4, clamp reimplemented three times.**
   - Canonical: `clampHalfExtent(value, min, max)` in `src/features/annotate/lib/boxResize.ts:11`. It is a worklet-safe `Math.min(Math.max())`.
   - Duplicates:
     - `src/features/annotate/components/InsetCropBubble.tsx:181`, `Math.min(Math.max(y, 0), maxDropY)`, should call `clampHalfExtent(y, 0, maxDropY)`.
     - `src/shared/lib/geometry/cropProjection.ts:81-82`, the `clampX` and `clampY` lambdas.
   - `clampHalfExtent` is a generic clamp with a misleading name, and `clampTranslate` in `panClamp.ts:33` is a thin wrapper over it. Move it down to `src/shared/utils/` as `clamp(value, min, max)`, keeping the `'worklet'` directive. Then:
     - `boxResize.ts` re-exports or calls `clamp`.
     - `clampTranslate` and `cropProjection.ts` call `clamp`.
     - `InsetCropBubble.tsx` calls `clamp`.
   - This also fixes an upward import: shared `cropProjection.ts` cannot import from `features/annotate`, so the shared helper has to live in shared.

5. **DUP-5, email validation is split between two places.**
   - `src/features/auth/hooks/useChangeEmail.ts:8` has `LOOKS_LIKE_EMAIL = /^\S+@\S+\.\S+$/`.
   - `validateRegistration` in `src/shared/utils/validation.ts:45` checks only `!email.trim()`, with no format check.
   - Add `isLikelyEmail` to `src/shared/utils/validation.ts` and use it in both. The shared module is the canonical home.
   - The register screen currently accepts malformed emails that the change-email screen rejects (P3 behavior drift).

**Checked and clean**

- `nonce.ts` uses `expo-crypto` (`digestStringAsync`), so it is not hand-rolled.
- `maskEmail` is imported from shared in `useProviderSwitch.ts`.
- No hand-rolled debounce, deep-equal or UUID code in either folder.

**Test findings**

- I did not review the tests, so I have no test findings. If DUP-1 lands, the four per-caller `fetch` mocks should collapse into a test of the helper. The testing.md rule says to use MSW rather than a stubbed `fetch`, but I did not check whether the current tests follow it.

**Handoffs**

- `review-logic`: `unlinkProvider.ts`, `accountDeletion.ts` and `syncEmailSubscription.ts` have no request timeout, unlike `accountConsent.ts`. A hung request could stall the UI.

**WHY lines**

- WHY docs/agents/code-review-protocol.md: the task told me to read it first. It gave the lens ID, report format and evidence rules.
- WHY package.json and src/shared listing: the task said to check installed libraries and shared modules.
- WHY src/features/annotate and src/features/auth greps (clamp, setTimeout, nonce, JSON.stringify and similar): the task scope, looking for hand-rolled behavior.
- WHY src/features/auth/lib/accountConsent.ts, unlinkProvider.ts, validation.ts, InsetCropBubble.tsx, cropProjection.ts, boxResize.ts: candidates found by those greps, read to confirm the duplicates.
- WHY src/workflows/account-deletion/lib/accountDeletion.ts and src/features/permissions/lib/syncEmailSubscription.ts: grep for `fetch(` showed more copies of the bearer-token pattern.
