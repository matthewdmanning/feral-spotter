# Baseline: review-duplication #2 (audit-review-duplication)

Transcript: agent-a4e6f939e8c27d987.jsonl

Lens DUP, scope `src/features/annotate` and `src/features/auth`. I did not write the report file `docs/reviews/...-code-audit-DUP.md`, because the caller asked for findings in the reply. Basis for all findings is `source` (read only, nothing run). Both annotate and auth are mostly clean. The findings below are small.

Counts: P2 x2, P3 x3.

**DUP-1 (P2, plausible): `Promise.race` plus `setTimeout` deadline hand-rolled twice in one file.**

- Where: `src/features/auth/lib/accountConsent.ts:49-73` (`request`) and `:215-222` (`syncAccountConsent`).
- Both build a `timer` variable, a `new Promise` that rejects or resolves on `setTimeout`, a `Promise.race`, and a `clearTimeout`. The `request` copy also wires an `AbortController`.
- Canonical: no shared timeout helper exists. `src/shared/lib/` has none and a grep of `src/shared` for `setTimeout`, `withTimeout` and `Promise.race` found nothing.
- Fix: add `withTimeout(promise, ms, onTimeout)` in `src/shared/lib/` and call it from both sites. I did not check whether `src/features/draft-submission` or `src/features/consent` has the same pattern; if either does, a shared helper is stronger.
- Also: `fetch` here does not go through a shared client. I did not verify whether other features POST with a bearer token. If they do, extract an authenticated-fetch helper into `src/shared/lib/`.

**DUP-2 (P2, plausible): retry and backoff hand-rolled outside TanStack Query.**

- Where: `src/features/auth/lib/accountConsent.ts:77-103` (`retryLater`, `succeeded`, `retries` Map).
- It keeps per-key attempt counts, a delay table (`RETRY_DELAYS_MS[Math.min(attempt, ...)]`) and timers by hand.
- `@tanstack/react-query` is installed, and `src/shared/lib/queryClient.ts` is the existing client. A `retry` and `retryDelay` option on a mutation or query would cover this.
- Caveat: this code runs outside React, with a per-uid guard (`isCurrentAccount`) and an offline queue. `queryClient.getMutationCache()` or `queryClient.fetchQuery({ retry, retryDelay })` can still run without a component.
- Fix: route `refreshConsentChoices` and `flushConsentRecords` through `queryClient` with `retryDelay: (n) => RETRY_DELAYS_MS[Math.min(n, ...)]`. Keep `isCurrentAccount` as the guard.
- Check this against ADRs in `docs/adr/` on consent timing before changing it. I did not read them.

**DUP-3 (P3, confirmed): inline clamp duplicates the existing helper.**

- Where: `src/features/annotate/components/InsetCropBubble.tsx:181`, `const clamped = Math.min(Math.max(y, 0), maxDropY)`.
- Canonical: `clampHalfExtent(value, min, max)` at `src/features/annotate/lib/boxResize.ts:11`. It does the same thing, and `panClamp.ts:35` already reuses it for `clampTranslate`.
- Fix: call `clampHalfExtent(y, 0, maxDropY)`. The name says "half extent", so consider renaming it to a generic `clamp` and moving it to `src/shared/utils/`.

**DUP-4 (P3, confirmed): Firebase error `code` cast repeated inline instead of a shared helper.**

- Where:
  - `src/features/auth/hooks/useChangeEmail.ts:56`: `(err as { code?: string }).code === 'auth/requires-recent-login'`
  - `src/features/auth/lib/firebaseAuthProvider.ts:227`: `(error as { code?: string }).code ?? ''`
  - `src/features/auth/lib/reauthErrors.ts:15`: the same cast again
- Canonical: `reauthErrors.ts`, which already holds `isWrongPasswordError` and `isSignInCancelled`.
- Fix: add `getAuthErrorCode(error)` and `isRequiresRecentLoginError(error)` there, and call them from the other two sites. `firebaseAuthProvider.ts` would call `getAuthErrorCode`. `useChangeEmail.ts` would call `isRequiresRecentLoginError`.

**DUP-5 (P3, plausible): repeated `busy` state in auth hooks.**

- Where: `useChangeEmail.ts:15`, `useAccountName.ts:16`, `usePasswordReset.ts:16`, `useProviderSwitch.ts:91`, `useAuthAttempt.ts:33`. Each has `const [busy, setBusy] = useState(false)`.
- The same try / `reportError` / `showError(..., authCopy.retryMessage)` shape also appears in several of them (`useAccountName.ts:38`, `usePasswordReset.ts:36`, `useProviderSwitch.ts:148`).
- Canonical: TanStack Query `useMutation` (`isPending`, `onError`), which is already installed. I did not read the hook bodies in full. Check whether they are close enough before recommending a shared `useAsyncAction` in `src/shared/hooks/`.

**Checked and clean**

- `src/features/auth/lib/nonce.ts` uses `expo-crypto` (`getRandomBytes`, `digestStringAsync`).
- UUIDs elsewhere use `randomUUID` from `expo-crypto`.
- No hand-rolled debounce, deep-equal or date math in annotate or auth.
- annotate has no store logic outside Zustand.

**Not reviewed**

- Parallel sources of truth between `src/` and `functions/src/`, such as consent URL or limit constants.
- The tests in both features (the protocol's test-review half). I did not read them.
- `docs/adr/`.
- Other features, for example whether `useAsyncAction` or `withTimeout` already exists in `src/features/draft-submission`.

Memory: nothing new to save. I used no stored facts.

**WHY lines**

- WHY `docs/agents/code-review-protocol.md`: the task said to read it first. It helped (report format, lens rules).
- WHY package.json, `src/shared`, feature dirs: the task said to read dependencies and the shared file list.
- WHY accountConsent/consentFlow/validation: grep hits for hand-rolled timers and email checks.
- WHY auth hooks, reauthErrors, annotate previousBoxes: look for copy-paste across units.
- WHY firebaseAuthProvider:227, useChangeEmail:56: inline error.code casts vs reauthErrors.
- WHY `src/shared`, `src/features/annotate`, `src/features/auth`: the task scope. I grepped for hand-rolled behavior that repeats a library or shared module.
