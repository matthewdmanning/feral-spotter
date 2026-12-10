# Baseline: review-mvvm #1 (audit-review-mvvm)

Transcript: agent-aa89eba12313d0bdd.jsonl

# Code audit: MVVM (`src/features/organizations`)

I did not write `docs/reviews/…-mvvm.md`. The task notes forbid report files, so the full report is below. Branch and sha not recorded. Scope: `src/features/organizations/**` and `src/app/organizations/**`. All findings are `source` basis. No tests were run.

## Summary

- Routes are thin: all four `src/app/organizations/**` files are one-line re-exports of screens.
- Every import direction is legal under the level rule. Only `SharedSightingsScreen` imports a higher level (`draft-submission`), and screens may. There are no `../` imports.
- The ViewModel seam is good for `MembersScreen`, the render body of `OrganizationScreen`, and the data side of `SharedSightingsScreen` (via `useSharedSightings`).
- One screen owns state and calls stores directly: `MembershipsScreen`.
- `SharedSightingsScreen` runs a network call and effect in a sub-component inside the screen file.
- Four non-screen components are fat Views: `OrganizationPermissions`, `LeaveChoices`, `SubmissionOrganizations` and `SharingSettings`.
- Counts: 5 P2 and 3 P3 findings, plus 1 P2 test gap and 1 P3 test note.

## Findings

### MVVM-1, P2: `MembershipsScreen` owns the Arrange state machine and calls stores directly

**Where:** `src/features/organizations/membership/screens/MembershipsScreen.tsx:29-45, 175-180, 193` · **Confidence:** confirmed
**Evidence:**

```
const hasName = !!useAuthStore((s) => s.user?.displayName?.trim())
const savedOrder = useMembershipOrderStore((s) => query.uid ? s.orders[query.uid] : undefined)
const [draftOrder, setDraftOrder] = useState<string[] | null>(null)
...
if (query.uid && draftOrder) useMembershipOrderStore.getState().setOrder(query.uid, draftOrder)
```

The screen holds the Arrange draft, the `dragging` flag, the invite `code`, and the derived `canArrange` and `arranging`. It reads two stores itself. It also writes the order store from an `onPress`. The join flow (`query.request({action:'joinOrganization', code}).then(ok => setCode(''))`, lines 116-124) is also screen-owned.
**Fix:** Add `useMembershipArrange()` and `useJoinOrganization()` hooks beside `useMemberships`. They return `{memberships, arranging, canArrange, start, save, cancel, dragging}`, `{code, setCode, canJoin, join}` and `hasName`. The View keeps only JSX and `router.push`. `orderMemberships` already exists in `membership/lib/summary.ts`.

### MVVM-2, P2: `SharedSightingsScreen` imports the network Model and runs a fetch effect in a View sub-component

**Where:** `src/features/organizations/sharing/screens/SharedSightingsScreen.tsx:14-18, 36-74, 107-131` · **Confidence:** confirmed
**Evidence:**

```
import { organizationRequest, organizationErrorMessage, isRequestCancelled } from '@/src/features/organizations/lib/api'
...
void organizationRequest<{ image: string }>({ action: 'sharedPhoto', ... }, uid, { signal })
```

`SharedPhoto` holds image, error and retry state, an abortable request, and the stale-guard `active` flag. `SharedPhotos` holds the one-at-a-time loading queue (`settled`, `onSettled`). The effect is legitimate (fetch plus abort cleanup), but it belongs in a ViewModel hook. As written, the sequencing rule can only be tested by rendering the whole screen.
**Fix:** Move these into `sharing/hooks/useSharedPhoto.ts` (`{image, error, retry}`) and `useSharedPhotoQueue(count)`. Move the components to `sharing/components/`. The screen then drops its `lib/api` import.

### MVVM-3, P2: `OrganizationPermissions` is a fat View with store mutation and dialog orchestration

**Where:** `src/features/organizations/sharing/components/OrganizationPermissions.tsx:57-153, 288` · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => { if (user && hydrated) void useOrganizationSharingStore.getState().sync(user.uid) }, [user, hydrated])
...
if (useAuthStore.getState().user?.uid !== uid) return
useOrganizationSharingStore.getState().revoke(uid, targetId, sightingId)
...
reviewed = await state.prepareReview(uid, item.mutationId) ... state.reconfirm(...) ... await persistOrganizationSharing()
```

The component:

- filters the ledger and outbox by organization and submission;
- derives the revoking status and the organization list;
- orchestrates the revoke confirmation dialog;
- runs the review, reconfirm and persist sequence, with account-switch guards;
- mixes `useAuth()` (line 57) with `useAuthStore.getState()` (line 113) in one file.

The `sync` effect is load-on-mount, which is acceptable. The rest is business flow.
**Fix:** Extract `useOrganizationPermissions({submissionId, organizationId})`. It returns `{permissions, pending, organizations, message, revoke(...), review(item), retrySync}`, with `showAlert` kept inside. The component keeps JSX only.

### MVVM-4, P2: `LeaveChoices` calls the API and snapshots a store in the component

**Where:** `src/features/organizations/membership/components/LeaveChoices.tsx:30-32, 103-136` · **Confidence:** confirmed
**Evidence:**

```
const saved = useOrganizationSharingStore.getState().accounts[uid]?.settings ?? DEFAULT_SHARING
...
void organizationRequest<{...}>({ action: 'reviewLeaving', organizationId }, uid, { signal: controller.signal })
```

The component owns the review lifecycle (loading, abort ref, error, `choice` and `review` coupling, mutation id minting) and calls `organizationRequest` directly. It also uses the non-reactive `getState()` read as a `useState` initializer.
**Fix:** Add `useLeaveReview(uid, organizationId)` in `membership/hooks`. It returns `{review, choice, loading, error, requestReview, reset}`.

### MVVM-5, P2: `SubmissionOrganizations` syncs derived draft state through an effect and holds the rules in the View

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:32-74, 80-82, 135-141` · **Confidence:** confirmed
**Evidence:**

```
const next = reconcileSharingDraft(draft, {...})
if (next !== draft) setDraft(next)
```

The effect reconciles a stored draft against directory and preference state. That is derived state synced into a store through an effect, with a 10-entry dependency array. The selection toggle logic (`[...selectedIds, id]` / `filter`) and the `confirmedSignature` rules sit in JSX handlers. `sharingSignature` and `reconcileSharingDraft` are already pure Model functions.
**Fix:** Move the effect and the handlers (`toggleOrganization`, `setAnonymous`, `confirm`, `decline`) into `useSubmissionSharing()`. Where possible, reconcile on read, not in an effect.

### MVVM-6, P3: `SharingSettings` form calls `getState().configure` inline

**Where:** `src/features/organizations/sharing/components/SharingSettings.tsx:57-60` · **Confidence:** confirmed
`useOrganizationSharingStore.getState().configure(uid, draft)` in `onPress` is a store write from a View. It is small; an `onSave` prop or a `useSharingSettings` hook would fix it. The `key={user.uid}` remount pattern is fine.

### MVVM-7, P3: Wrong home and stray subfeature coupling

**Where:** `sharing/screens/SharedSightingsScreen.tsx:11, 20` and `membership/screens/OrganizationScreen.tsx:11` · **Confidence:** confirmed

- `describeCat` is imported from `features/draft-submission/lib/attributes` (level 6) by a level-5 feature. The screens rule permits it, but two units need it, so per PROJECT_STRUCTURE.md it should move to `shared/lib`.
- The sharing screen uses `layout` styles from `membership/components/styles`. Hoist the shared layout to `organizations/components/styles`.
- `OrganizationScreen` (membership) imports `sharing/components/OrganizationPermissions`. PROJECT_STRUCTURE.md says membership uses core permission operations "without importing sharing". The screens rule makes this pass lint. `eslint.config.js` has no match for `membership`, `sharing` or `interactions`, so the subfeature boundary is convention only. Either enforce it or amend the doc to say screens may compose across subfeatures.

### MVVM-8, P3: `useMemberships` writes across stores from a fetch helper

**Where:** `src/features/organizations/membership/hooks/useMemberships.ts:40-42` · **Confidence:** plausible
`fetchMemberships` calls `useOrganizationSharingStore.getState().acceptLedger(...)`, which is a Model-level side effect inside a data-fetch helper. The comment gives a reason (apply acknowledged outcomes even after the user leaves the screen), so this may be intended. It would be cleaner as a sharing-store action or an `organizations/lib` function that the hook calls.

## Test findings

### MVVM-T-1, P2: Coverage gap for the logic that stays in Views

The tests seed real stores and use MSW and `queryWrapper`, which is correct. I found no mocking of the hook or store under test. The only `jest.mock` calls are `expo-router`, `liveFix` and `firebaseUpload`. A grep of the tests for the screen-owned rules matched `SharedSightingsScreen.test.tsx`, `flow.memberships.test.tsx` and `LeaveChoices.test.tsx`, but I did not read their bodies. I cannot confirm that they assert the one-at-a-time photo queue, photo retry, Arrange Cancel leaving the saved order intact, or Arrange Save. If those are missing, a mutation that breaks them would likely pass. Extracting the hooks from MVVM-1, 2, 3 and 5 would let these rules be tested without a full render.

### MVVM-T-2, P3: `OrganizationsRuntime.test.tsx` mutates real stores with `setState`

This is acceptable. It tests an effects component against real stores. No change needed.

## Handoffs

- `review-logic`: `SharedSightingsScreen.tsx:52-74`. `onSettled` is in the effect deps and fires from `finally` on every retry. A retry after failure calls it again and over-counts `settled` in `SharedPhotos`, which could start the next photo early. Plausible only; needs a trace.
- `review-logic`: `useMemberships.ts:57-76`. The `onError` reconciliation runs after the mutation has errored and can race a newer `setQueryData`.
- `review-navigation-ui`: `SubmissionOrganizations.tsx:195` calls `router.push` from a component embedded in a create screen. This is fine as a View trigger, but check back-stack behavior.

## Not reviewed

- `interactions/hooks/usePinInteractions.ts`, `PinInteractions.tsx`, `SharedSightingsMap.tsx`, `MemberCard.tsx`, `useOrganizationDirectory.ts`, `useOrganizationSharingStore.ts` and `lib/*`. I only grepped them for imports and store use and did not read them in full.
- `functions/` was not reviewed.
- No ADR other than 0006 was read, and 0006 does not touch this area beyond the `draft.ts` boundary.

## Memory

Nothing new worth saving.

## WHY lines

- WHY docs/agents/code-review-protocol.md: task said to read it first; it gave the report format, severity and evidence rules.
- WHY docs/PROJECT_STRUCTURE.md: task said to read it in full; it gave the level table, screens rule and organization subfeature layout.
- WHY src/features/organizations/**/*: task scope; I used it to list the files.
- WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
- WHY docs/adr/0006-submission-draft-boundary.md: named in the lens instructions; not relevant to this area.
- WHY .claude/useeffect-audit.md: named in the lens instructions; a 2026-07 snapshot that predates the organizations code, so no findings.
- WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
- WHY docs/agents/testing.md: protocol required reading for the test half of the lens.
- WHY the grep over components, screens and hooks for `organizationRequest|getState|use…Store|firestore|fetch|useEffect|AsyncStorage`: lens item 3, Model bypass and fat Views.
- WHY the grep for imports from higher units: lens item 6, dependency direction.
- WHY src/app/organizations/**: lens item 5, routes not thin.
- WHY the grep for `../` imports: lens item 6, import style.
- WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
- WHY src/app/organizations/*.tsx (the Bash `head`): the Glob listed them; I checked that they only re-export.
- WHY the `jest.mock|spyOn|setState` grep over `__tests__`: lens test checks for mocked hooks and stores under test.
- WHY the `it(` count grep: gauging test size; not useful.
- WHY the grep for Arrange, saveOrder, orderMemberships, sharedPhoto and so on in tests: lens coverage-gap check for the logic that lives in Views.
- WHY eslint.config.js (the grep for membership|sharing|interactions): to see whether the subfeature boundaries are enforced.
- WHY the grep for `organizations/sharing|organizations/membership` imports: to find cross-subfeature coupling.
