### audit-review-mvvm — Baseline: review-mvvm #2

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY docs/agents/code-review-protocol.md: the task says to read it first and follow it exactly.
2. [doc] `/home/user/feral-spotter/docs/PROJECT_STRUCTURE.md` (7,931 chars) — WHY PROJECT_STRUCTURE.md: the task said to read it in full. It gave the level table, the screens rule and the organization subfeature rules.
3. [search] `glob 'src/features/organizations/**' in /home/user/feral-spotter` (3,412 chars) — no reason given
4. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembersScreen.tsx` (2,056 chars) — no reason given
5. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/OrganizationScreen.tsx` (4,038 chars) — no reason given
6. [code] `/home/user/feral-spotter/src/features/organizations/membership/screens/MembershipsScreen.tsx` (7,548 chars) — no reason given
7. [code] `/home/user/feral-spotter/src/features/organizations/sharing/screens/SharedSightingsScreen.tsx` (8,329 chars) — WHY src/features/organizations/membership/screens/*.tsx and sharing/screens/SharedSightingsScreen.tsx: the task said to flag screens that own state or call stores directly.
8. [doc] `/home/user/feral-spotter/docs/adr/0006-submission-draft-boundary.md` (7,184 chars) — WHY docs/adr/0006-submission-draft-boundary.md: the task listed it as required reading. It was not relevant to this area.
9. [search] `grep "from '@/src/(features|workflows|core)/[^']+'" in /home/user/feral-spotter/src/features/organizations` (14,587 chars) — WHY src/features/organizations/{hooks,components,_/hooks,_/components,lib}: the screens delegate to these, so I'm checking for Model calls and store use in them and for import-direction problems.
10. [search] `grep 'useEffect|getState\\(\\)|firestore|fetch\\(|MMKV|AsyncStorage|organizationRequest' in /home/user/feral-spotter/src/features/organizations` (8,546 chars) — WHY src/features/organizations/{hooks,components,_/hooks,_/components,lib}: the screens delegate to these, so I'm checking for Model calls and store use in them and for import-direction problems.
11. [code] `/home/user/feral-spotter/src/features/organizations/membership/hooks/useMemberships.ts` (4,198 chars) — WHY useMemberships.ts: the ViewModel the screens call; I checked what it exposes.
12. [code] `/home/user/feral-spotter/src/features/organizations/membership/components/LeaveChoices.tsx` (6,251 chars) — WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but `SharingSettings.tsx`.
13. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/OrganizationPermissions.tsx` (6,849 chars) — WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but `SharingSettings.tsx`.
14. [code] `/home/user/feral-spotter/src/features/organizations/components/OrganizationsRuntime.tsx` (2,898 chars) — WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but `SharingSettings.tsx`.
15. [code] `/home/user/feral-spotter/src/features/organizations/sharing/components/SubmissionOrganizations.tsx` (3,558 chars) — WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but `SharingSettings.tsx`.
16. [code] `/home/user/feral-spotter/src/features/organizations/sharing/lib/consent.ts` (2,450 chars) — WHY LeaveChoices.tsx, OrganizationPermissions.tsx, SharingSettings.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, consent.ts: the grep hits showed Model calls in View components. I read all but `SharingSettings.tsx`.
17. [search] `glob 'src/features/auth/lib/index.ts*' in /home/user/feral-spotter` (30 chars) — no reason given
18. [code] `/home/user/feral-spotter/src/features/auth/lib/index.ts` (4,177 chars) — WHY src/features/auth/lib/index.ts*: `lib/api.ts` imports `@/src/features/auth/lib`, and PROJECT_STRUCTURE.md bans barrels.
19. [shell] `ls src/app/organizations 2>/dev/null; find src/app -path '*organizations*' -type f | head -20; for f in $(find src/app -path '*organizations*' -type f); do echo` (1,279 chars) — no reason given
20. [shell] `cd /home/user/feral-spotter/src/features/organizations && grep -rln "sharedPhoto\|retryPhoto" . ; echo ---; grep -rn "setOrder\|Arrange\|saveOrder\|arrange" --i` (3,683 chars) — no reason given

**Totals:** auto-loaded 8,213 chars; docs read 19,901 chars; 20 read calls; first edit: none; hook fired 20x.
