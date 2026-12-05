### audit-review-logic — Baseline: review-logic #1

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY code-review-protocol.md: the task prompt told me to read it and follow it; it gave the evidence rules, severity scale and report format.
2. [doc] `/home/user/feral-spotter/docs/agents/domain.md` (10,299 chars) — WHY domain.md: the task prompt required it in full; it gave the "Library pick" term and the single-source rule.
3. [search] `grep 'getAssetsAsync|MediaLibrary|launchImageLibrary|launchImageLibraryAsync|Upload Photos' in /home/user/feral-spotter/src` (793 chars) — WHY getAssetsAsync|MediaLibrary|launchImageLibrary|Upload Photos in src: the task names the Upload Photos picker, and I'm grepping for the photo-query call. It found the picker hook.
4. [search] `grep 'getAssetsAsync|getPhotos|CameraRoll|MediaLibrary' in /home/user/feral-spotter/modules` (158 chars) — no reason given
5. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/useLibraryPhotoPicker.ts` (5,923 chars) — WHY useLibraryPhotoPicker.ts: the grep matched it as the `launchImageLibraryAsync` caller. It already cites #411 at line 82.
6. [code] `/home/user/feral-spotter/src/features/permissions/lib/libraryPermission.ts` (1,345 chars) — WHY libraryPermission.ts: the permission gate the picker calls before the query, read to rule out a permission-scoped cause.
7. [shell] `git log --oneline -8 -- src/features/library-picker/hooks/useLibraryPhotoPicker.ts; git status --short | head; git branch --show-current; grep -n "expo-image-pi` (972 chars) — WHY git log / package.json / grep tests: I'm checking whether the #411 `legacy` workaround is committed and which expo-image-picker version it targets. I'm also checking which tests cover it.
8. [search] `grep 'legacy|launchImageLibraryAsync' in /home/user/feral-spotter/src` (2,575 chars) — WHY getAssetsAsync|MediaLibrary|launchImageLibrary|Upload Photos in src: the task names the Upload Photos picker, and I'm grepping for the photo-query call. It found the picker hook.
9. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts` (3,681 chars) — WHY useLibraryPhotoPicker.selection.test.ts: the grep showed a test that mentions #411. I'm reading it to see what it actually asserts.
10. [shell] `git log -S"legacy: Platform" --oneline -- src/features/library-picker | head; git log --all --oneline --grep=411 | head; grep -n "411" docs/planning/2026-11-08-` (158 chars) — WHY git log / package.json / grep tests: I'm checking whether the #411 `legacy` workaround is committed and which expo-image-picker version it targets. I'm also checking which tests cover it.
11. [shell] `git log -S"legacy: Platform" --oneline -- src/features/library-picker | head; git log --all --oneline --grep=411 | head; git blame -L80,92 src/features/library-` (2,013 chars) — WHY git log -S / blame: I want to know when the `legacy` option arrived and whether the commit 4f4ac775 for #412 is on this branch.
12. [shell] `git branch -a --contains 4f4ac775 | head; git show 4f4ac775 --stat | head -20; git show 4f4ac775 -- src/features/library-picker/hooks/useLibraryPhotoPicker.ts |` (10,711 chars) — WHY git show 4f4ac775 / backlog: the commit message and backlog row describe how #411 was handled and its status.
13. [shell] `ls app.config.* app.json 2>/dev/null; grep -n -i "image-picker\|READ_MEDIA\|READ_EXTERNAL\|MediaLibrary\|photosPermission\|blockedPermissions\|permissions" app.` (1,020 chars) — WHY git log / package.json / grep tests: I'm checking whether the #411 `legacy` workaround is committed and which expo-image-picker version it targets. I'm also checking which tests cover it.
14. [code] `/home/user/feral-spotter/app.json` (2,838 chars) — WHY app.json: Android permission and plugin config, to check whether an empty Photos tab could come from a media-permission scope.
15. [search] `grep '#411|411|content chooser|legacy: true' in /home/user/feral-spotter/docs/implementations/2026-08-01-sprint-camera-implementation.md` (2,123 chars) — WHY docs/implementations/2026-08-01-sprint-camera-implementation.md (grep for 411): the grep hits in docs pointed to this record of the #411 diagnosis and device checks.

**Totals:** auto-loaded 8,213 chars; docs read 15,085 chars; 15 read calls; first edit: none; hook fired 13x.
