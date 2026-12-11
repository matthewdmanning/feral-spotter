### audit-review-logic — Baseline: review-logic #3

**Auto-loaded:**

- `/home/user/feral-spotter/CLAUDE.md` (Project, 36 chars)
- `/home/user/feral-spotter/docs/agents/project_instructions.md` (Project, 8,177 chars)

**Reads (in order):**

1. [doc] `/home/user/feral-spotter/docs/agents/code-review-protocol.md` (4,786 chars) — WHY code-review-protocol.md: the task named the LOGIC lens, which points to this protocol. It gave severity and report rules, but not where the picker code is.
2. [search] `grep 'MediaLibrary|getAssetsAsync|CameraRoll' in /home/user/feral-spotter/src` (367 chars) — WHY src/features/library-picker: the grep hit list put the picker hook there. The hook uses expo-image-picker, not a MediaLibrary query.
3. [shell] `cd /home/user/feral-spotter/src/features/library-picker && find . -type f | head -50; grep -rn "MediaLibrary\|getAssetsAsync\|mediaType\|album" --include=*.ts -` (2,914 chars) — no reason given
4. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/useLibraryPhotoPicker.ts` (5,923 chars) — WHY useLibraryPhotoPicker.ts: this is the hook that launches the picker, and it contains the `legacy` option.
5. [code] `/home/user/feral-spotter/src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts` (4,600 chars) — WHY useLibraryPhotoPicker.selection.test.ts: it is the test that covers the picker options, so it answers whether any test would catch #411.
6. [shell] `git log --oneline -12 -- src/features/library-picker/hooks/useLibraryPhotoPicker.ts; git log -S"legacy" --oneline -- src/features/library-picker | head; grep -r` (158 chars) — no reason given
7. [code] `/home/user/feral-spotter/src/features/permissions/lib/libraryPermission.ts` (1,345 chars) — WHY libraryPermission.ts: the picker calls this gate. I need to see whether the Android permission flow could explain an empty Photos tab. I'll rerun the history lookup without touching node_modules.
8. [shell] `git log --oneline -12 -- src/features/library-picker/hooks/useLibraryPhotoPicker.ts; git log -S"legacy" --oneline -- src/features/library-picker | head; grep -r` (1,115 chars) — no reason given
9. [shell] `git show e4f39034 --stat | head -5; git show e4f39034 -- src/features/library-picker | head -80; grep -n "411" docs/planning/2026-11-08-backlog-2026-11-07.md; s` (5,468 chars) — no reason given
10. [shell] `git log -p -S"legacy" --format='%h %s' -- src/features/library-picker/hooks/useLibraryPhotoPicker.ts | grep -n "legacy\|^[0-9a-f]\{8\} " | head -20; git log --o` (744 chars) — WHY useLibraryPhotoPicker.ts: this is the hook that launches the picker, and it contains the `legacy` option.
11. [shell] `grep -n -i "411\|photo picker\|photopicker\|legacy" docs/test-drives/run-notes/2026-08-02-shutter-photopicker-state.md docs/test-drives/run-notes/2026-09-12-iss` (4,732 chars) — no reason given
12. [doc] `/home/user/feral-spotter/docs/implementations/2026-08-01-sprint-camera-implementation.md` (4,777 chars) — WHY 2026-08-01-sprint-camera-implementation.md: the grep hit it for #411, and it holds the dated 2026-10-25 fix entry with the evidence and limits.

**Totals:** auto-loaded 8,213 chars; docs read 9,563 chars; 12 read calls; first edit: none; hook fired 11x.
