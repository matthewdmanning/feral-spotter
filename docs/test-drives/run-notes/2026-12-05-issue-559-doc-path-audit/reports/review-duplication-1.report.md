# Baseline: review-duplication #1 (audit-review-duplication)

Transcript: agent-a34a020c6d4f6b504.jsonl

DUP review of src/features/annotate and src/features/auth (source read only; I wrote no report file and ran nothing). The two features have little hand-rolled library behavior. The main duplicate is the authenticated-POST fetch, which is copied across five modules. There are no P1 findings.

**DUP-1, P2: authenticated JSON POST fetch is repeated.** Basis: source. Confidence: confirmed.

- Where: src/features/auth/lib/unlinkProvider.ts:42-50 and src/features/auth/lib/accountConsent.ts:42-72 (`request()`). The same `Authorization: Bearer ${token}` plus `'Content-Type': 'application/json'` block also appears outside the two features:
  - src/features/draft-submission/lib/upload/uploadAdmission.ts:70-76
  - src/features/permissions/lib/syncEmailSubscription.ts:16
  - src/features/organizations/lib/api.ts:90
  - src/workflows/account-deletion/lib/accountDeletion.ts:88
- Evidence: each module gets a token (`authProvider.getToken(...)` or `user.getIdToken`), builds the same headers, and does `fetch(url, {method:'POST', ...})`. The accountConsent copy adds AbortController plus a Promise.race timeout. The other copies have no timeout, so they can hang.
- Fix: add one shared helper, for example `authedFetch(url, init, { forceRefresh, timeoutMs })` in `src/shared/lib/`. Move the timeout logic from `accountConsent.request` into it. `accountConsent`, `unlinkProviderOnServer` and the four modules above should call it. It must take `authProvider.getToken` as a parameter, because shared code cannot import from features (PROJECT_STRUCTURE.md direction). The helper therefore stays in `src/shared/lib/` and takes the token getter as an argument, or lives with the auth module if the import direction forbids it.

**DUP-2, P3: clamp is written out four times.** Basis: source. Confidence: confirmed.

- `Math.min(Math.max(v, lo), hi)` appears at:
  - src/features/annotate/lib/boxResize.ts:17 (`clampHalfExtent`, which carries a `'worklet'` directive)
  - src/features/annotate/components/InsetCropBubble.tsx:181
  - src/shared/lib/geometry/cropProjection.ts:81-82 (`clampX` and `clampY`)
  - src/features/annotate/lib/panClamp.ts:35 (`clampTranslate`, a wrapper that delegates to `clampHalfExtent` with swapped arguments)
- Fix: keep `clampHalfExtent` as the canonical function, but move it to a shared math util such as `src/shared/lib/geometry/clamp.ts`, still marked `'worklet'`. It is a generic clamp, not an annotate concern. InsetCropBubble.tsx:181 and cropProjection.ts:81-82 should call it. `clampTranslate` can stay as a thin wrapper.
- The shared geometry folder is the lower level cropProjection already uses, so annotate would import downward.

**Checked, not duplicates**

- `diameter.ts` uses `Math.sqrt(w**2 + h**2)`, while InsetCropBubble.tsx:197 uses `Math.hypot`. These are two different one-off expressions, not a shared algorithm. Swapping `Math.sqrt(...)` for `Math.hypot` is optional.
- `nonce.ts` already uses expo-crypto (`getRandomBytes`, `digestStringAsync`), so it is fine.
- accountConsent.ts has three `setTimeout` timers (lines 51, 91 and 219). I did not trace whether they are real retry/backoff duplication. This is plausible only. Check whether the retry delay and attempt counting at line 82 onwards duplicate a pattern elsewhere. TanStack Query is installed, but these retries run outside React.

**Test findings:** none. I did not review tests.

**Handoffs:** none.

**Not reviewed:** I did not check the strings, constants and types shared with functions/src (point 4 of the lens). I did not read the annotate screen and component bodies in full, only grepped them.

**Memory:** nothing new to save.

**WHY lines**

- WHY docs/agents/code-review-protocol.md: the task said to read it first. It gave the report format and evidence rules.
- WHY package.json and the src/shared listing: the task said to check the installed libraries and the shared modules.
- WHY grep over src/features/annotate and src/features/auth for clamp, setTimeout, fetch, hash and similar patterns: the lens says to grep by behavior.
- WHY src/features/auth/lib/accountConsent.ts, unlinkProvider.ts, nonce.ts, boxResize.ts: the grep showed repeated fetch, timer and clamp patterns there.
- WHY src/features/auth/lib/accountConsent.ts request(), uploadAdmission.ts, cropProjection.ts: the grep showed similar bearer-token fetches and clamp lines there.
