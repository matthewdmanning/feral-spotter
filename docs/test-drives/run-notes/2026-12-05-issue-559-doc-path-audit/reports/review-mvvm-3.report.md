# Baseline: review-mvvm #3 (audit-review-mvvm)

Transcript: agent-adfdfea74cace4874.jsonl

# Code audit — MVVM, `src/features/organizations`

I did not write `docs/reviews/YYYY-MM-DD-code-audit-mvvm.md`. The spawn notes forbid report files, so the report is returned here and no files were changed. I did not run any tests; all findings are `source` or `test-read`. I read the four screens, the memberships/pager/shared-sightings hooks, `MemberCard`, `LeaveChoices`, `SubmissionOrganizations`, `SharingSettings`, `OrganizationsRuntime`, the routes, and the first 150 lines of `OrganizationPermissions`.

## Summary

- **Counts:** 6 P2 and 4 P3. No P1. The dependency direction is clean, but the screens and components are fat Views that own state or reach into stores and the network.
- **Biggest leak:** `MembershipsScreen` owns Arrange and join-code state, reads two stores directly, and builds wire-protocol request bodies. `useMemberships().request(body)` also pushes that protocol into every View.
- **Network from a View:** `SharedSightingsScreen` (`SharedPhoto`) and `LeaveChoices` call `organizationRequest` directly, with abort, retry and serial-queue logic in the component.
- **Components with store sequences:** `OrganizationPermissions`, `SharingSettings` and `SubmissionOrganizations` run multi-step store sequences through `getState()` in handlers. `SubmissionOrganizations` also syncs derived draft state through a 10-dependency `useEffect`.
- **Clean:** the four `src/app/organizations/**` routes are one-line re-exports. `MembersScreen` is thin. There are no barrels and no `../` imports. External importers of organizations are all at a higher level, are screens, or are providers.
- **Tests:** they use real stores and mock only at the edges, which is good. The gap is that none of the logic being extracted is tested below the render.

## Findings

### MVVM-1 — P2: `MembershipsScreen` owns state and calls stores directly

**Where:** `src/features/organizations/membership/screens/MembershipsScreen.tsx:29-46,175-180,193` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
const hasName = !!useAuthStore((s) => s.user?.displayName?.trim())
const savedOrder = useMembershipOrderStore((s) => query.uid ? s.orders[query.uid] : undefined)
...
useMembershipOrderStore.getState().setOrder(query.uid, draftOrder)
```

- The View owns `code`, `draftOrder` and `dragging` state.
- It runs `orderMemberships` itself and derives `canArrange` and the join-button enabled rule (`!query.online || query.busy || !hasName || !code.trim()`).
- It does the persistence write on Save, and reads `useAuthStore` again just to key the form (line 193).

**Human path:** Memberships tab → Arrange → drag → Save. The persisted write happens inside a JSX `onPress`.
**Fix:** add `useMembershipsScreen()` in `membership/hooks/`. It returns `{ memberships, canArrange, arranging, startArranging, reorder, saveOrder, cancelArranging, code, setCode, canJoin, join, hasName }`. Move `displayName` into `useMemberships`, or read it from the auth hook the sharing components use. The screen keeps only the layout.

### MVVM-2 — P2: `useMemberships().request(body)` makes Views build wire-protocol bodies

**Where:** `MembershipsScreen.tsx:117-121`, `membership/components/MemberCard.tsx:66-68,94-98`, `useMemberships.ts:96-106`, `MemberCard.tsx:27` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
void query.request({ action: 'joinOrganization', code: code.trim() })
query.request({ action: 'leaveOrganization', organizationId, choice })
query: ReturnType<typeof useMemberships>
```

- The ViewModel exposes one untyped `Body = Record<string, unknown>` entry point. Components know the server action names.
- `MemberCard` receives the whole ViewModel object and uses it to build the request.
- `request()` also has two behaviours depending on whether `body` is given: refresh or mutate.

**Fix:** expose typed verbs: `refresh()`, `join(code)`, `leave(orgId, choice)`, `resumeLeaving(orgId)`. Pass `MemberCard` just `busy`, `onResume` and `onLeave`. Keep `Body` private to the hook.

### MVVM-3 — P2: `SharedSightingsScreen` calls the service from a View inside `useEffect`

**Where:** `src/features/organizations/sharing/screens/SharedSightingsScreen.tsx:36-101,107-131` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => {
  ...
  void organizationRequest<{ image: string }>({ action: 'sharedPhoto', ... }, uid, { signal })
```

- `SharedPhoto` owns the fetch, abort, error mapping, retry counter and the "settled → load next" queue inside the screen file.
- `organizationRequest` is imported straight from `lib/api` into a screen. That bypasses the ViewModel layer that `useOrganizationPager` and `useMemberships` provide.
- Cleanup is correct. The problem is layering and testability, not a leak.
- The screen also owns `selectedId` and `mapTouched` state. That is UI-only and acceptable.

**Fix:** extract `useSharedPhoto({ organizationId, sightingId, index })`, ideally as a `useQuery` with a `signal`. Extract `useSerialPhotoQueue(photoCount)` into `sharing/hooks/`. The screen keeps the rendering.

### MVVM-4 — P2: `LeaveChoices` calls the network and does a non-reactive store read in a View

**Where:** `membership/components/LeaveChoices.tsx:30-32,46-51,103-136` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
const saved = useOrganizationSharingStore.getState().accounts[uid]?.settings ?? DEFAULT_SHARING
...
void organizationRequest<{...}>({ action: 'reviewLeaving', organizationId }, uid, { signal })
```

- The component runs a state machine (`keep`, `anonymous`, `review`, `choice`, `loading`, `error`).
- It mints `randomUUID()` mutation ids in handlers and runs an abort ref.
- It calls `getState()` during render, not in a handler. It is only used as the `useState` initializer, so it runs and is discarded on every render.

**Fix:** extract `useLeaveReview({ uid, organizationId, onLeave })`. It owns review, abort, the choice and the mutation id. The initial settings come from a selector or a lazy initializer. The component renders checkboxes and buttons.

### MVVM-5 — P2: `OrganizationPermissions` is a fat View with store sequences

**Where:** `sharing/components/OrganizationPermissions.tsx:57-150` (and `:288` by grep; I did not read lines 150-end) · **Basis:** source · **Confidence:** confirmed for lines 57-150
**Evidence:**

```
if (useAuthStore.getState().user?.uid !== uid) return
useOrganizationSharingStore.getState().revoke(uid, targetId, sightingId)
...
reviewed = await state.prepareReview(uid, item.mutationId)
...
await persistOrganizationSharing(); void state.sync(uid)
```

- Inside the component:
  - the `revoke` and `review` flows, with the account-switch guard;
  - the prepare → confirm → reconfirm → persist → sync sequence;
  - the dialog copy assembly (`reviewMessage`);
  - permission and outbox filtering by organization and submission;
  - a mount `useEffect` that calls `sync`.
- It also reads `useAuth()` and `useAuthStore` for the same uid.

**Fix:** `useOrganizationPermissions({ organizationId, submissionId })` in `sharing/hooks/`. It returns `{ permissions, pending, revoke, review, message }`. Keep `reviewMessage` in `sharing/lib/`.

### MVVM-6 — P2: `SubmissionOrganizations` uses `useEffect` to sync derived state into the Submission store

**Where:** `sharing/components/SubmissionOrganizations.tsx:32-74,77-81` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => { ... const next = reconcileSharingDraft(draft, {...}); if (next !== draft) setDraft(next) }, [user, enabled, hydrated, directory.cache, ... draft, setDraft, directory.organizations])
```

- The effect reconciles the draft from the directory, the preferred ids and the location, then writes it back to a persisted store.
- The deps include `draft`, which the effect itself changes, so it relies on `next !== draft` identity to terminate.
- The component also has four `useSubmissionStore` selectors, computes `sharingSignature` in render, and builds the `patch` and `confirmedSignature` writes inline.
- No ADR-0006 conflict. `setOrganizationSharing` resets in the store.

**Fix:** move this into `useSubmissionSharing()` in `sharing/hooks/` (or make `reconcileSharingDraft` a derived selector plus one explicit action). The component keeps the render.

### MVVM-7 — P3: `SharingSettings` and `OrganizationsRuntime` run store operations from the View layer

**Where:** `sharing/components/SharingSettings.tsx:20-24,58-60`; `components/OrganizationsRuntime.tsx:13-58` · **Basis:** source · **Confidence:** confirmed

- `SharingSettings` reads the store by selector and writes with `useOrganizationSharingStore.getState().configure(uid, draft)` in `onPress`. It needs a `useSharingSettings()` hook returning `{ saved, save }`.
- `OrganizationsRuntime` is a headless component that reads seven stores via `getState()` (auth, flag, sharing, directory, Submission, consent, UI) and runs the refresh and AppState orchestration. The `useEffect` cleanup is right. It belongs as `useOrganizationsRuntime()` in `hooks/`, with the component reduced to `() => { useOrganizationsRuntime(); return null }`.

### MVVM-8 — P3: `OrganizationScreen` and `MembershipsScreen` read the auth store only to key a remount

**Where:** `OrganizationScreen.tsx:19-20`, `MembershipsScreen.tsx:193-194` · **Basis:** source · **Confidence:** confirmed

- `useAuthStore((s) => s.user?.uid)` is called in the screen only to reset local state on account switch.
- It is correct, but it duplicates the `uid` already exposed by `useMemberships`.
- A view-model hook such as `useAccountScopedKey()` would remove the store import from the screens.

### MVVM-9 — P3: types for the data model are imported from `functions/src` in several client files

**Where:** `useMemberships.ts:13`, `LeaveChoices.tsx:16`, `MemberCard.tsx:15` import from `@/functions/src/organizations/membership/domain`; `useSharedSightings.ts:3` instead uses `@/src/shared/types/Organizations` · **Basis:** source · **Confidence:** plausible

- These are type-only imports, but they tie client View code to the server source tree.
- `PROJECT_STRUCTURE.md` points to `src/server-types/` and `shared/types/`. I did not check whether ESLint allows `@/functions/**` from `src`.
- Move `MembershipList`, `MembershipSummary` and `LeaveChoice` to `shared/types/Organizations` or `server-types`.

### MVVM-10 — P3: membership screen composes a sharing component, against the documented split

**Where:** `membership/screens/OrganizationScreen.tsx:11,88` · **Basis:** source · **Confidence:** plausible

- `PROJECT_STRUCTURE.md` says membership "uses core permission operations without importing sharing" and "membership works with sharing disabled". The screens rule technically allows this import.
- `OrganizationScreen` renders `OrganizationPermissions` from `sharing/components`.
- Moving that component to `components/` (the core permission operations, as the doc describes), or composing it in the route, would restore the documented split. Treat this as a doc/code mismatch and an open question, not a verdict.

## Test findings

### MVVM-T-1 — P2: coverage gap, extracted logic would only be tested through a full render

**Basis:** test-read · **Confidence:** confirmed

- Arrange/Save/Cancel and the join-code rules are tested only in `membership/screens/__tests__/flow.memberships.test.tsx` (full render, real stores).
- There is no hook-level test for the Arrange state machine, the leave-review state machine or the permission review sequence. `LeaveChoices.test.tsx` and `flow.sharingManagement.test.tsx` cover them only through render.
- Once MVVM-1/4/5/6 are done, add `renderHook` tests with real stores. Keep the flow tests for wiring.

### MVVM-T-2 — P3: coverage gap, shared photo retry

**Basis:** test-read · **Confidence:** plausible

- `SharedSightingsScreen.test.tsx` references `sharedPhoto` (lines 22, 60) but a grep of the organizations tests found nothing for `retryPhoto` or "Retry photo".
- The failure → retry → recovery path in `SharedPhoto` (`setError('')`, `retry(...)`) looks untested.
- Realistic mutation it would miss: retry that never re-fetches, or leaves the error showing.

No improper mocks found. Tests use real stores via `setState`, `jest.spyOn(fetch)` is limited to `api.test.ts` (check against testing.md/MSW), and `jest.mock` is used only for `expo-router`, liveFix and upload.

## Handoffs

- `review-logic`: `useMemberships.ts:57-76` `onError` reconcile path (`fetchMemberships(...).catch(() => undefined)` then sets `{ memberships: [] }` on 401/403). Check races between the mutation error handler and the disabled query.
- `review-logic`: `SharedSightingsScreen.tsx:116-117` `onSettled` is created once via `useState(() => ...)` and fires per photo including retries, so `settled` can exceed `photoCount`. Check double-counting on retry.
- `review-duplication`: `OrganizationPermissions`, `SharingSettings` and `SubmissionOrganizations` each repeat the `user ? (s.accounts[user.uid] ?? EMPTY_ORGANIZATION_ACCOUNT) : EMPTY...` selector. Extract one `useSharingAccount()`.
- `review-navigation-ui`: `SubmissionOrganizations.tsx:195` and screens call `router.push` from components and screens with hard-coded paths. Check against the navigation conventions.

## Not reviewed

- `OrganizationPermissions.tsx` lines 150-end (only grepped), `useOrganizationSharingStore.ts`, `useOrganizationDirectory.ts`, `useOrganizationsFlag.ts`, `lib/*`, `interactions/*`, `SharingFieldInputs`. The interactions folder was not read for MVVM leaks.
- I did not run ESLint or tests (no tool run). I did not verify that the `@/functions/**` imports pass the boundary config.
- I did not check `.claude/useeffect-audit.md` (not looked for).
- A mid-task redirect did not apply. No memory items worth saving.

## WHY lines

WHY docs/agents/code-review-protocol.md: the task said to read it first. It gave the report format and severity rules.
WHY docs/PROJECT_STRUCTURE.md: the task said to read it in full. It gave the level table, the screens rule and the organizations subfeature rules.
WHY src/features/organizations/**/_: the task scope. It listed the unit's files.
WHY src/features/organizations/_/screens/*.tsx: the task says to flag screens that own state or call stores directly.
WHY organizations hooks (useMemberships, useMembershipOrderStore, useOrganizationPager, useSharedSightings, useOrganizationsFlag): the screens call them, so I need the ViewModel and Model seam.
WHY sharing/components and components/ files, lib/api.ts: the lens flags components that call the network or stores directly.
WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I limited it to View-layer files.
WHY from '@/src/features/organizations/(sharing|membership|interactions)/ greps: to check subfeature import direction against the PROJECT_STRUCTURE.md subfeature rules.
WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
WHY src/app/organizations routes (via Bash cat) and external importers of organizations: the lens item "routes not thin", and a check that lower-level units don't import organizations.
WHY MemberCard.tsx: it is passed the whole `useMemberships` ViewModel by the screens, so I read it to see how it uses it.
WHY docs/adr/0006-submission-draft-boundary.md: the task names it. SubmissionOrganizations writes the draft store.
WHY organizations test files (jest.mock/setState grep): the lens includes test review, so I checked for mocked hooks and stores.
WHY flow.memberships and SharedSightingsScreen tests (Arrange/retryPhoto grep): checking coverage of the screen-owned behaviors I flagged.
WHY src/shared/hooks/useSubmissionStore.ts and draft.ts (organizationSharing grep): ADR-0006 makes draft.ts the teardown owner, so I checked whether `organizationSharing` is reset by the store.
