### audit-review-logic — Baseline: review-logic #2

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY code-review-protocol.md: the task said to read it first and follow it. It helped: it gave the lens ID, evidence rules and report format.
2. [doc] `/home/user/feral-spotter/docs/agents/domain.md` (10,299 chars) — WHY domain.md: the task said to read it in full. It helped: it defines "Library pick" and "Upload Photos".
3. [search] `grep 'MediaLibrary|getAssetsAsync|getAlbumsAsync|expo-media-library' in /home/user/feral-spotter/src` (756 chars) — WHY src/features/library-picker/**/*: the grep results listed this feature. It helped: it gave the hook and two tests.
4. [search] `grep 'Upload Photos' in /home/user/feral-spotter` (158 chars) — no reason given
5. [search] `glob 'src/features/library-picker/**/*' in /home/user/feral-spotter` (237 chars) — no reason given
6. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/useLibraryPhotoPicker.ts` (5,923 chars) — WHY useLibraryPhotoPicker.ts: the grep and glob output pointed here. It helped: it holds the `launchImageLibraryAsync` call, and a comment there cites #411.
7. [code] `/home/user/feral-spotter/src/features/permissions/lib/libraryPermission.ts` (1,345 chars) — WHY libraryPermission.ts: the picker imports it. It helped: it shows the gate does not shape the query.
8. [shell] `git log --oneline -8 -- src/features/library-picker && git status --short | head && grep -n '"expo-image-picker"\|"expo":\|"expo-media-library"' package.json &&` (2,562 chars) — WHY grep of app.json for permission and blocked: the issue showed denied media permissions. It helped: it showed `READ_MEDIA_IMAGES` is declared and the plugin `photosPermission` values are false.
9. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts` (6,432 chars) — WHY useLibraryPhotoPicker.selection.test.ts: the legacy grep pointed here. It helped, but its comment at line 132 contradicts the source comment.
10. [shell] `git log -S"legacy: Platform.OS" --oneline -- src/features/library-picker | head; git log --oneline -3; git branch --show-current; sed -n 60,80p app.json` (1,087 chars) — WHY src (grep for "legacy"), package.json, app.json: I wanted to know whether the workaround is in HEAD and which plugin config applies. It helped: the test at line 132 cites #411.
11. [shell] `git log --oneline --all -i --grep='411' | head; echo ---; git log -L81,92:src/features/library-picker/hooks/useLibraryPhotoPicker.ts --oneline -s | head -20; ec` (3,661 chars) — WHY useLibraryPhotoPicker.ts: the grep and glob output pointed here. It helped: it holds the `launchImageLibraryAsync` call, and a comment there cites #411.
12. [shell] `gh issue view 411 --json title,body,state,comments 2>&1 | head -60` (787 chars) — WHY gh issue view 411 (GraphQL, failed with 403), then `gh api repos/.../issues/411` (worked): I wanted the issue text. It helped: it gave the reproduction and the "not yet investigated" list.
13. [shell] `git show 4f4ac775 --stat | head -20; git show 4f4ac775 -- src | head -120; echo; git branch -a --contains 4f4ac775 | head; git merge-base --is-ancestor 4f4ac775` (758 chars) — WHY git history (commit 4f4ac775 "use Android content chooser for library picks (#412)"): the grep on #411 found it. It is the fix for this bug, so it should show the intent.
14. [shell] `gh api repos/matthewdmanning/feral-spotter/issues/411 --jq '.title, .state, .body' 2>&1 | head -60` (1,964 chars) — no reason given
15. [shell] `git diff 67a92070 4f4ac775 -- src docs app.json | head -150; echo ----; git log --oneline -S"legacy: " -- src/features/library-picker src/hooks | head; echo ---` (7,448 chars) — WHY git history (commit 4f4ac775 "use Android content chooser for library picks (#412)"): the grep on #411 found it. It is the fix for this bug, so it should show the intent.
16. [shell] `grep -n -i "permission\|blocked" app.json | head -30` (882 chars) — WHY grep of app.json for permission and blocked: the issue showed denied media permissions. It helped: it showed `READ_MEDIA_IMAGES` is declared and the plugin `photosPermission` values are false.

**Totals:** auto-loaded 8,213 chars; docs read 15,085 chars; 16 read calls; first edit: none; hook fired 15x.
