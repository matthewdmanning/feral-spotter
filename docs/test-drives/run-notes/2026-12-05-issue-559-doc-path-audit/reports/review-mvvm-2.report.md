# Baseline: review-mvvm #2 (audit-review-mvvm)

Transcript: agent-a4ec4c5ce8f5f690f.jsonl

Code audit (MVVM lens) for src/features/organizations. I wrote no report file: the task note said not to, so findings are inline. Nothing was edited, staged or run. Finding IDs are MVVM-1..8 and one test finding MVVM-T-1. Basis is source or test-read; I did not run any tests.

## Summary

- 3 of the 4 screens own state or call stores directly. MembersScreen is clean (it delegates to useOrganizationPager). Routes in src/app/organizations/** are thin one-line re-exports.
- The heaviest Fat Views are components, not screens. LeaveChoices runs a network review flow. OrganizationPermissions runs a store confirm/persist/sync sequence.
- No level-table or screens-rule violations. The only import oddity is lib/api.ts importing the auth `lib` folder, and that file is not a re-export barrel.
- Tests are sound: the flow tests use real stores and fakeOrganizationsService with almost no application mocks.
- Counts: 0 P1, 5 P2, 3 P3.

## Findings

- MVVM-1 (P2) sharing/screens/SharedSightingsScreen.tsx:36-131, 171-172. The screen defines SharedPhoto, which calls `organizationRequest({action:'sharedPhoto'...})` inside useEffect and owns image/error/attempt state, the abort controller and the one-at-a-time photo queue (SharedPhotos, onSettled). It also owns selectedId and mapTouched. Fix: move the photo load and queue into sharing/hooks/ (useSharedPhoto, useSharedPhotoQueue). Move selection and mapTouched into useSharedSightings or a sibling hook.
- MVVM-2 (P2) membership/screens/MembershipsScreen.tsx:29-46, 175-181, 193. The screen reads useMembershipOrderStore, owns draftOrder/code/dragging/arranging state, derives the order, and does `useMembershipOrderStore.getState().setOrder(query.uid, draftOrder)` in onPress. It reads useAuthStore twice (hasName, and uid for the remount key). Fix: add a useMembershipArrange hook (and a join-form hook) in membership/hooks/.
- MVVM-3 (P2) membership/components/LeaveChoices.tsx:30-32, 103-135. The component reads `useOrganizationSharingStore.getState()` (non-reactive) and calls organizationRequest({action:'reviewLeaving'}) in onPress. It holds 8 pieces of state plus an AbortController ref, assembles the LeaveChoice payload and mints randomUUID. Fix: extract useLeaveChoice into membership/hooks/.
- MVVM-4 (P2) sharing/components/OrganizationPermissions.tsx:66-69, 88-153. The component calls useAuthStore.getState(), store revoke, prepareReview, reconfirm, persistOrganizationSharing and sync in handlers. It also does list filtering and a Map merge, and a sync-on-mount effect. OrganizationScreen reaches the Model through it. Fix: extract useOrganizationPermissions({submissionId, organizationId}).
- MVVM-5 (P2) components/OrganizationsRuntime.tsx:13-57 and sharing/components/SubmissionOrganizations.tsx:46-74. OrganizationsRuntime is a component that renders null: it is really a ViewModel hook (refreshAll across 3 stores, 3 effects, an AppState listener) parked in components/. SubmissionOrganizations uses an effect to reconcile the draft and call setDraft, which is derived state synced via effect. Fix: make a useOrganizationsRuntime hook; derive or reconcile the draft in a hook or the store. I did not trace where OrganizationsRuntime is mounted.
- MVVM-6 (P3) membership/screens/OrganizationScreen.tsx:19, 27. The screen calls useAuthStore and useOrganizationsFlag selectors directly (uid only for a remount key; flag for the Shared-sightings link). useMemberships already returns uid. Fix: return uid and sharingEnabled from a hook. The same key={uid} remount pattern is in MembershipsScreen:192-194.
- MVVM-7 (P3) sharing/lib/consent.ts:43-64 and lib/api.ts:56-63. The Model reads four stores via getState() (confirmedSharing), and api.ts defaults expectedUid from useAuthStore. Fix: pass the inputs in, as sharingSignature already does. Low urgency.
- MVVM-8 (P3) lib/api.ts:2. `import { authProvider } from '@/src/features/auth/lib'` resolves to the folder index (src/features/auth/lib/index.ts). That file defines authProvider and builds the dev stub; it is not a re-export barrel, so probably not a violation, but name the defining file if the auth owner agrees.

## Test findings

No P1 or P2 test findings. SharedSightingsScreen.test.tsx and flow.memberships.test.tsx use real stores and fakeOrganizationsService, and exercise real events (Arrange, drag, Cancel, Save) with assertions on real store state.

- MVVM-T-1 (P3, plausible): once the hooks in MVVM-1..4 are extracted, add renderHook tests with real stores for the photo queue and the LeaveChoices review flow. They are now exercised only through full renders.

## Handoffs

- logic: sharing/screens/SharedSightingsScreen.tsx:117 and :52-74. SharedPhotos creates onSettled with useState(() => ...), and SharedPhoto's effect has onSettled and attempt in its deps. A retry re-runs the effect and calls onSettled again, which bumps `settled` a second time and may release the next photo early. Plausible; needs a trace.
- navigation-ui: membership/screens/MembershipsScreen.tsx:49-63. headerRight is a closure over memberships and canArrange; check that it refreshes after Cancel.

## Not reviewed

useOrganizationSharingStore.ts internals, useOrganizationDirectory.ts, usePinInteractions.ts and PinInteractions.tsx (only grepped); SharingSettings.tsx (only grepped); functions/; ADRs other than 0006 (not relevant to this area); where OrganizationsRuntime is mounted; .claude/useeffect-audit.md (not checked).

Relevant files, all under /home/user/feral-spotter/src/features/organizations/: membership/screens/MembershipsScreen.tsx, membership/screens/OrganizationScreen.tsx, sharing/screens/SharedSightingsScreen.tsx, membership/components/LeaveChoices.tsx, sharing/components/OrganizationPermissions.tsx, components/OrganizationsRuntime.tsx, sharing/components/SubmissionOrganizations.tsx, sharing/lib/consent.ts.

Memory: nothing new worth saving.

## Doc-path audit: WHY lines

- WHY docs/agents/code-review-protocol.md: the task said to read it first and follow it exactly. It gave the scope, evidence rules and report format.
- WHY PROJECT_STRUCTURE.md: the task said to read it in full. It gave the level table, the screens rule and the organization subfeature rules.
- WHY src/features/organizations/**: the review target named in the task. It gave the file list.
- WHY src/features/organizations/membership/screens/*.tsx and sharing/screens/SharedSightingsScreen.tsx: the task said to flag screens that own state or call stores directly.
- WHY docs/adr/0006-submission-draft-boundary.md: the task listed it as required reading. It was not relevant to this area.
- WHY src/features/organizations/{hooks,components,_/hooks,_/components,lib}: the ViewModel layer for the screens above.
- WHY from '@/src/(features|workflows|core)/[^']+': to check import direction across all non-test files. It confirmed there were no level-table violations.
- WHY useEffect|getState()|firestore|fetch(|MMKV|AsyncStorage|organizationRequest: to find Model calls and effects in View files.
- WHY useMemberships.ts: the ViewModel the screens call; I checked what it exposes.
- WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but SharingSettings.tsx.
- WHY src/features/auth/lib/index.ts*: lib/api.ts imports @/src/features/auth/lib, and PROJECT_STRUCTURE.md bans barrels.
- WHY src/features/auth/lib/index.ts: to check whether it is a re-export barrel. It is not; it defines authProvider.
- WHY src/app/**organizations**: the routes check from the lens. All four routes are one-line re-exports.
- WHY SharedSightingsScreen.test.tsx and flow.*.test.tsx mocks: the lens's test-review half.
- WHY src/features/organizations/**/**tests**: to check coverage of screen-owned logic.
