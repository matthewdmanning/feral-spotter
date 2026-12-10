### audit-review-mvvm — Baseline: review-mvvm #3

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY docs/agents/code-review-protocol.md: instructed by the task to read it first.
2. [doc] `/home/user/feral-spotter/docs/PROJECT_STRUCTURE.md` (7,931 chars) — WHY docs/PROJECT_STRUCTURE.md: the task said to read it in full. It gave the level table, the screens rule and the organizations subfeature rules.
3. [search] `glob 'src/features/organizations/**/*' in /home/user/feral-spotter` (3,412 chars) — no reason given
4. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembersScreen.tsx` (2,056 chars) — no reason given
5. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/OrganizationScreen.tsx` (4,038 chars) — no reason given
6. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembershipsScreen.tsx` (7,548 chars) — no reason given
7. [code] `/home/user/feral-spotter/src/features/organizations/sharing/screens/SharedSightingsScreen.tsx` (8,329 chars) — no reason given
8. [code] `/home/user/feral-spotter/src/features/organizations/membership/hooks/useMemberships.ts` (4,198 chars) — no reason given
9. [code] `/home/user/feral-spotter/src/features/organizations/membership/hooks/useMembershipOrderStore.ts` (957 chars) — no reason given
10. [code] `/home/user/feral-spotter/src/features/organizations/hooks/useOrganizationPager.ts` (3,220 chars) — no reason given
11. [code] `/home/user/feral-spotter/src/features/organizations/sharing/hooks/useSharedSightings.ts` (714 chars) — no reason given
12. [search] `grep "from '@/src/(features|workflows|core|shared/hooks|shared/lib)|useEffect|getState\\(\\)|organizationRequest|fetch\\(|MMKV|firestore|useAuthStore" in /home/user/feral-spotter/src/features/organizations` (2,159 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.
13. [search] `grep "getState\\(\\)|organizationRequest|useEffect|Store\\b|fetch\\(|from '@/src/(workflows|features/(history|draft-submission|camera|annotate|library))" in /home/user/feral-spotter/src/features/organizations` (9,747 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.
14. [search] `grep "from '@/src/features/organizations/(sharing|membership|interactions)/" in /home/user/feral-spotter/src/features/organizations` (190 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.
15. [search] `grep "from '@/src/features/organizations/(sharing|interactions)/" in /home/user/feral-spotter/src/features/organizations/membership` (185 chars) — WHY flow.memberships and SharedSightingsScreen tests: checking coverage of the screen-owned behaviors I'm flagging (Arrange/save order, serial photo loading, retry).
16. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/OrganizationPermissions.tsx` (5,797 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
17. [code] `/home/user/feral-spotter/src/features/organizations/membership/components/LeaveChoices.tsx` (6,251 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
18. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/SubmissionOrganizations.tsx` (7,821 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
19. [code] `/home/user/feral-spotter/src/features/organizations/components/OrganizationsRuntime.tsx` (2,898 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
20. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/SharingSettings.tsx` (2,473 chars) — WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
21. [search] `glob 'src/app/**/organizations/**/*' in /home/user/feral-spotter` (148 chars) — no reason given
22. [shell] `for f in src/app/organizations/index.tsx 'src/app/organizations/[id]/index.tsx' 'src/app/organizations/[id]/members.tsx' 'src/app/organizations/[id]/sightings.t` (1,028 chars) — WHY src/app/organizations routes and consumers of organizations components: the routes check, and a check that lower-level units such as settings (level 4) don't import organizations (level 5).
23. [code] `/home/user/feral-spotter/src/features/organizations/membership/components/MemberCard.tsx` (3,809 chars) — WHY MemberCard.tsx: it is passed the whole `useMemberships` ViewModel by the screens, so I read it to see how it uses it.
24. [doc] `/home/user/feral-spotter/docs/adr/0006-submission-draft-boundary.md` (7,184 chars) — WHY docs/adr/0006-submission-draft-boundary.md: the task names it. SubmissionOrganizations writes the draft store.
25. [search] `grep 'jest\\.mock\\(|jest\\.spyOn\\(|setState\\(' in /home/user/feral-spotter/src/features/organizations` (12,829 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.
26. [search] `grep 'Arrange|saveOrder|Save order|retryPhoto|Retry photo|sharedPhoto|useMembershipOrderStore' in /home/user/feral-spotter/src/features/organizations` (1,747 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.
27. [search] `grep 'organizationSharing|setOrganizationSharing' in /home/user/feral-spotter/src` (1,064 chars) — WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I'm limiting it to View-layer files to find direct store and network use.

**Totals:** auto-loaded 8,213 chars; docs read 19,901 chars; 27 read calls; first edit: none; hook fired 27x.
