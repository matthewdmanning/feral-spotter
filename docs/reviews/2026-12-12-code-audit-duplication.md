# Code audit — duplication

Reviewed 2026-12-12 on `chore-merge-settings-ui-camera` at `9227619` (PR #566). Scope: `git diff origin/main...origin/chore-merge-settings-ui-camera -- src functions/src modules` (146 files). All evidence read with `git show origin/chore-merge-settings-ui-camera:<path>`.

## Summary

- 0 P1, 2 P2, 3 P3, 1 test finding (P3). Nothing here is user-visible; all are maintainability.
- DUP-1 (P2): the new request deadline in `exportLink.ts:42-56` is a line-for-line copy of `accountConsent.ts:48-74`. This is the second identical copy of the abort-and-race kernel. A small `withDeadline` helper in `src/shared/lib/` is warranted for these two. `organizations/lib/api.ts` is a different shape (caller signal, 408 mapping) and should stay as it is.
- DUP-2 (P2): the callable fetch skeleton (POST, Bearer token, JSON body, `response.json().catch(() => null)`) now exists in 6 places. A shared helper is warranted only for the transport, not for the error mapping. Each caller's refusal/ambiguity rules differ on purpose. Do not merge them into one "callable client".
- `functions/src/export/adapters.ts` vs `functions/src/erasure/adapters.ts`: no shared helper warranted. They share `userPrefix` already (correct reuse). Their operations differ (list+read vs delete).
- The PR removes the old drift in the root vs submission `Stack` options (prior DUP-9) as a side effect. The submission-only `HeaderRight` gear is deleted.
- Tests: `flow.userDataExport.test.tsx` uses MSW and the real timeout path. No hand-rolled mocks of shipped libraries found.

## Findings

### DUP-1 — P2: the request deadline is copied from `accountConsent.ts`

**Where:** `src/workflows/user-data-export/lib/exportLink.ts:42-56` and `src/features/auth/lib/accountConsent.ts:48-74` · **Basis:** source · **Confidence:** confirmed
**Evidence:** both files hold this block, differing only in the error class and constant:

```ts
const controller = new AbortController()
let timer: ReturnType<typeof setTimeout> | undefined
const deadline = new Promise<never>((_, reject) => {
  timer = setTimeout(() => { controller.abort(); reject(new Error(...)) }, MS)
})
try { return await Promise.race([work, deadline]) } finally { clearTimeout(timer) }
```

A third, different timeout lives in `src/features/organizations/lib/api.ts:69-115`. It folds in a caller `signal`, a `timedOut` flag mapped to `OrganizationSyncError(408)`, and listener cleanup. The PR also adds `asTimeoutMs` in `src/shared/config/constants.ts`, so the clamp logic is correct for one constant only. `REQUEST_TIMEOUT_MS` (10 s, `accountConsent.ts:23`) and `ORGANIZATION_REQUEST_TIMEOUT_MS` (`constants.ts:246`) are plain literals.
**Failure scenario:** a fix to the pattern lands in one copy. Examples: Hermes's `AbortController` not rejecting a pending `getToken()`, or the leaked losing promise's unhandled rejection after the deadline wins. The other copy keeps the bug. The `fetchLink` promise that loses the race in `exportLink.ts:52` can reject after the deadline with an AbortError nobody handles; the same holds in `accountConsent.ts`.
**Fix:** add `withDeadline<T>(ms, makeError, run: (signal: AbortSignal) => Promise<T>)` in `src/shared/lib/` (for example `deadline.ts`). It owns the controller, the timer, the race and `clearTimeout`, and attaches a no-op `.catch` to the losing `run`. Use it in `exportLink.ts` and `accountConsent.ts`. Leave `organizations/lib/api.ts` alone: its cancel-vs-timeout contract is not the same algorithm, and forcing it through the helper would add options for no gain. Keep `asTimeoutMs` in `constants.ts`. Move it to the same shared level only if a second env-tunable timeout appears.

### DUP-2 — P2: the callable HTTP transport is written six times

**Where:** `src/workflows/user-data-export/lib/exportLink.ts:63-71`, `src/features/auth/lib/unlinkProvider.ts:53-60`, `src/workflows/account-deletion/lib/accountDeletion.ts:85-92`, `src/features/permissions/lib/syncEmailSubscription.ts:17-24`, `src/features/auth/lib/accountConsent.ts:61-66`, `src/features/organizations/lib/api.ts:90` · **Basis:** source · **Confidence:** confirmed
**Evidence:** each builds `{ method: 'POST', headers: { Authorization: \`Bearer ${token}\`, 'Content-Type': 'application/json' }, body: JSON.stringify(...) }`. Four of them also do `(await response.json().catch(() => null)) as {...} | null` (`exportLink.ts:72`, `unlinkProvider.ts:65`, `accountDeletion.ts:96`, `uploadAdmission.ts:78`). `unlinkProvider.ts:8-10`and`exportLink.ts:38`each say they copy the protocol because auth is lower than workflows, so the copying is a known layering workaround.
**Judgement:** a shared helper is warranted for the transport only:`postCallable(url, token, data, signal?) -> { response, body }`in`src/shared/lib/`, with the token passed in (so `shared`never imports`auth`). It would not take over the outcomes. `unlinkProvider` (`UNLINK_UNCONFIRMED`/`UNLINK_REFUSED`), the deletion callable (`Ambiguous`/`Refused`/`RecentSignIn`) and `exportLink`(throw on non-link) have different refusal semantics, and a unifying "result" type would be a speculative abstraction. Do the transport extraction together with DUP-1, since both touch the same lines in`exportLink.ts`. It also removes the need for the "auth may not import workflows" comments. Priority is below DUP-1: the six copies are small and each is stable.
**Fix:** `src/shared/lib/callable.ts`with the helper. Migrate`exportLink`, `unlinkProvider`and`callDeletionCallable`in the same change. Leave`syncEmailSubscription`(a non-callable body,`status`error) and`uploadAdmission` for later.

### DUP-3 — P3: `ExportLink` is declared by hand on both sides

**Where:** `src/workflows/user-data-export/lib/exportLink.ts:20-24` and `functions/src/export/exportLinks.ts:7-11` · **Basis:** source · **Confidence:** confirmed
**Evidence:** identical `{ url: string; expiresAt: string }`. The client's `isLink` guard (`exportLink.ts:29-36`) is the only runtime check. This matches the existing pattern of hand-mirrored wire types (prior DUP-7, DUP-8). `src/server-types/` holds only `anchor.ts` and is not a type bridge.
**Fix:** none now. Two fields with a runtime guard is cheaper than a cross-package type. Revisit if a third field is added. Pin the shape with one shared contract test if the team wants a guard.

### DUP-4 — P3: three Settings pages repeat the card scaffold

**Where:** `src/features/settings/screens/settings/PrivacyScreen.tsx:59-102`, `PreferencesScreen.tsx:72-138` · **Basis:** source · **Confidence:** plausible
**Evidence:** `<GlassSurface kind="card" style={styles.card}><Text accessibilityRole="header" style={styles.cardTitle}>…` repeats about 8 times across the pages. The frame itself is correctly shared (`SettingsPage.tsx`).
**Fix:** optional `SettingsCard({ title, children })` in the same folder. Low value: each use is 3 lines.

### DUP-5 — P3: `isoOrNull` and small date helpers in `functions/src/export/adapters.ts`

**Where:** `functions/src/export/adapters.ts:14-15` · **Basis:** source · **Confidence:** confirmed
**Evidence:** `value ? new Date(value).toISOString() : null`. No equal helper exists elsewhere in `functions/src` (grep for `toISOString`), so this is not a duplicate. `new Date(value)` on an unparseable string throws `RangeError` and fails the whole export. This is a logic point (handoff), not duplication.

## Considered, not findings

- `functions/src/export/adapters.ts` vs `functions/src/erasure/adapters.ts`: both use `userPrefix` from `submissionLayout`, `getStorage().bucket(...)` and `db()` from `organizations/store`. The export lists and reads; erasure deletes by prefix. `exportPrefix` in `exportLinkStore.ts:31` is a new `exports/{uid}/` layout helper beside `userPrefix`. Keep it local: it is a different bucket path family and `deleteAll` is its only other user.
- `useUserDataExport` and `useUserDataDeletion` share the `running` ref guard; the export one is 20 lines, so extraction is not worth it.
- `userDataDeletion.ts` already reuses `callDeletionCallable` instead of copying it (correct reuse; this is the pattern the other callers should follow once DUP-2 exists).
- `EmailSubscriptionRuntime` / `saveEmailOptIn`: one queue (`enqueueEmailOptInSync`) is shared; no second copy.
- `SegmentedControl`, `BottomButtonColumn`, `AppButton` and `TextField` changes extend the shared components rather than forking them.

## Test findings

### DUP-T-1 — P3: `flow.userDataExport.test.tsx` and `flow.userDataDeletion.test.tsx` repeat the constants mock and `answer()` helper

**Where:** `src/features/settings/screens/settings/__tests__/flow.userDataExport.test.tsx:31-54` · **Basis:** test-read · **Confidence:** plausible
**Evidence:** each flow test re-declares `jest.mock('@/src/shared/config/constants', …requireActual…)`, the `expo-router` mock and an MSW `answer(reply)` wrapper over `server.use(http.post(URL, …))`. MSW is correct (not a stubbed `fetch`). Two files with the same shape are fine; add a `src/test-utils/` callable handler only when a third callable flow test appears. After DUP-1, add one unit test for `withDeadline` and keep a single timeout flow case here.
`asTimeoutMs.test.ts` is a good table test with no redundancy.

## Handoffs

- `logic`: `functions/src/export/adapters.ts:14` — `new Date(value).toISOString()` throws on an unparseable timestamp and would fail the whole export.
- `logic`: `src/workflows/user-data-export/lib/exportLink.ts:52` — the losing `fetchLink` promise can reject unhandled after the deadline wins.

## Not reviewed

- `functions/src/export/__tests__` and emulator tests beyond a skim (no run).
- Camera, annotate, history, and organization test-file renames and deletions (mostly `flow.` renames) for non-duplication aspects.
- No test was run (`node_modules` not relied on).

## Docs read

- `docs/agents/code-review-protocol.md`
- `docs/reviews/2026-11-24-code-audit-duplication.md` (headings; DUP-9 fixed in passing by this PR; DUP-7, DUP-8, DUP-17 not touched by this diff and not repeated)
- `docs/adr/` listing; ADR-0011 named in code comments (not opened in full)
- `docs/PROJECT_STRUCTURE.md` (the `server-types/` line only, via grep)
