### audit-review-mvvm — Baseline: review-mvvm #1

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY docs/agents/code-review-protocol.md: instructed by the task to read it first.
2. [doc] `/home/user/feral-spotter/docs/PROJECT_STRUCTURE.md` (7,931 chars) — WHY docs/PROJECT_STRUCTURE.md: task said to read it in full; it gave the level table, screens rule and organization subfeature layout.
3. [search] `glob 'src/features/organizations/**/*' in /home/user/feral-spotter` (3,412 chars) — no reason given
4. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembersScreen.tsx` (2,056 chars) — WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
5. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/OrganizationScreen.tsx` (4,038 chars) — WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
6. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembershipsScreen.tsx` (7,548 chars) — WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
7. [code] `/home/user/feral-spotter/src/features/organizations/sharing/screens/SharedSightingsScreen.tsx` (8,329 chars) — WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
8. [doc] `/home/user/feral-spotter/docs/adr/0006-submission-draft-boundary.md` (7,184 chars) — WHY docs/adr/0006-submission-draft-boundary.md: named in the lens instructions; not relevant to this area.
9. [search] `glob '.claude/useeffect-audit.md' in /home/user/feral-spotter` (26 chars) — no reason given
10. [doc] `/home/user/feral-spotter/.claude/useeffect-audit.md` (4,020 chars) — WHY .claude/useeffect-audit.md: named in the lens instructions; a 2026-07 snapshot that predates the organizations code, so no findings.
11. [code] `/home/user/feral-spotter/src/features/organizations/membership/hooks/useMemberships.ts` (4,198 chars) — WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
12. [code] `/home/user/feral-spotter/src/features/organizations/membership/hooks/useMembershipOrderStore.ts` (957 chars) — WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
13. [code] `/home/user/feral-spotter/src/features/organizations/hooks/useOrganizationPager.ts` (3,220 chars) — WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
14. [code] `/home/user/feral-spotter/src/features/organizations/sharing/hooks/useSharedSightings.ts` (714 chars) — WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
15. [doc] `/home/user/feral-spotter/docs/agents/testing.md` (15,818 chars) — WHY docs/agents/testing.md: protocol required reading for the test half of the lens.
16. [search] `grep 'organizationRequest|getState\\(\\)|use[A-Za-z]*Store\\(|firestore|fetch\\(|useEffect|AsyncStorage|asyncStorage' in /home/user/feral-spotter/src/features/organizations` (6,329 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
17. [search] `grep 'features/(draft-submission|history|camera-control|library-picker|annotate|workflows)|src/workflows|src/core|features/settings' in /home/user/feral-spotter/src/features/organizations` (148 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
18. [search] `glob 'src/app/**/organizations/**' in /home/user/feral-spotter` (148 chars) — no reason given
19. [search] `grep '\\.\\./' in /home/user/feral-spotter/src/features/organizations` (16 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
20. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/OrganizationPermissions.tsx` (11,332 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
21. [code] `/home/user/feral-spotter/src/features/organizations/membership/components/LeaveChoices.tsx` (6,251 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
22. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/SubmissionOrganizations.tsx` (7,821 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
23. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/SharingSettings.tsx` (2,473 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
24. [code] `/home/user/feral-spotter/src/features/organizations/components/OrganizationsRuntime.tsx` (2,898 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
25. [shell] `cd /home/user/feral-spotter/src/app/organizations && head -50 index.tsx '[id]/index.tsx' '[id]/members.tsx' '[id]/sightings.tsx'` (461 chars) — no reason given
26. [search] `grep 'jest\\.mock\\(|jest\\.spyOn\\(|mockReturnValue|setState\\(' in /home/user/feral-spotter/src/features/organizations` (12,966 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
27. [search] `grep '^\\s*(it|test)\\(|^describe\\(' in /home/user/feral-spotter/src/features/organizations` (357 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
28. [search] `grep 'Arrange|saveOrder|orderMemberships|sharedPhoto|retryPhoto|reviewLeaving|reconcileSharingDraft|Review sharing|prepareReview' in /home/user/feral-spotter/src/features/organizations` (466 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.
29. [search] `grep 'membership|sharing|interactions' in /home/user/feral-spotter/eslint.config.js` (16 chars) — WHY eslint.config.js (the grep for membership|sharing|interactions): to see whether the subfeature boundaries are enforced.
30. [search] `grep 'organizations/sharing|organizations/membership' in /home/user/feral-spotter/src/features/organizations` (4,235 chars) — WHY src/features/organizations/**/*: task scope; I used it to list the files.

**Totals:** auto-loaded 8,213 chars; docs read 39,739 chars; 30 read calls; first edit: none; hook fired 30x.
