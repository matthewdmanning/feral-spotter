# Baseline: review-logic #3 (audit-review-logic)

Transcript: agent-a5f9ba4ce0636ad95.jsonl

**Root cause of #411: not confirmed. The app builds no photo query, and the Jest suite cannot catch the bug.** I traced this from source and docs only. I did not run anything, and I could not read `node_modules`, so no claim here is verified against the library or a device. No `docs/reviews` report was written, because this task said to return findings directly.

## What the photo query is

- `/home/user/feral-spotter/src/features/library-picker/hooks/useLibraryPhotoPicker.ts:81-92` calls `ImagePicker.launchImageLibraryAsync`. It uses no `MediaLibrary` or `getAssetsAsync` call, so the app has no query of its own to be wrong.
- On Android the default for that call is the system Photo Picker (`PickVisualMedia`). That picker decides what appears under Photos and under Collections, from the provider's own index. This is source-read, with `docs/implementations/2026-08-01-sprint-camera-implementation.md:312` as the evidence. That note describes the installed version as 56.0.19, but `package.json:61` pins `~58.0.10`, so it needs re-checking.
- The most likely cause is a system-side index or provider problem on the Pixel 7 / API 37 device in #411. The Photos tab appears to rely on an index that the Collections tab does not. This is plausible, not confirmed.
- The permission gate is unlikely to be the cause. The implementation note (lines 318-322) says `getMediaLibraryPermissions` returns an empty list on Android 13 and newer, so the denied `READ_MEDIA_*` values in #411 do not establish a missing permission. `app.json:30` declares `READ_MEDIA_IMAGES`, and `libraryPermission.ts:14-21` accepts `GRANTED` or `limited`.

## What the code does about it now

`useLibraryPhotoPicker.ts:82-84` already contains a workaround that skips the Photo Picker:

```
// Bypass the Android Photo Picker's empty Photos tab (#411)...
legacy: Platform.OS === 'android',
```

- It was added in `e4f39034`, labelled "2026-10-25 fix" in the implementation note, and switches Android to the `ACTION_GET_CONTENT` content chooser.
- The note itself says (lines 307-308) that this is "a picker-routing workaround, not a repair to the system Photo Picker's index".
- It also says no device, emulator or `adb` was available to observe the failing activity (lines 324-327).
- The backlog (`docs/planning/2026-11-08-backlog-2026-11-07.md:16`) still lists #411 as open and needing reproduction on the affected device.
- So any new report of the empty Photos tab comes either from a build without `legacy: true`, or from the workaround not being enough. Only a device check can tell which.

## Findings

**LOGIC-1 (P2, plausible, source): the workaround's side effects are unchecked.**

- Code after the picker call (lines 98-134) assumes picker output behaves like the Photo Picker's.
- The content chooser can return provider or cloud URIs.
- It ignores `selectionLimit`. The code trims the result at line 108, so that part is handled.
- If its assets lack EXIF, `classifyLibraryPickTime` falls back to manual time.
- Nothing tests those URIs or the missing-EXIF case on Android.

**LOGIC-T-1 (P1 test gap, test-read): no test can catch #411.**

- `useLibraryPhotoPicker.selection.test.ts:121-142` (`/home/user/feral-spotter/src/features/library-picker/hooks/__tests__/`) mocks `launchImageLibraryAsync` and asserts the options it was called with, per platform (`legacy: platform === 'android'`).
- That would catch someone deleting `legacy`, as the implementation note's isolated-worktree check showed.
- It cannot catch the actual bug, because the empty Photos tab is native picker behaviour that Jest never runs.
- A passing suite says nothing about whether Android users can see their photos.
- Closing #411 needs the device checklist at implementation note lines 340-349.

**LOGIC-T-2 (P3, test-read): inverted comment.** `useLibraryPhotoPicker.selection.test.ts:132` reads "Removing legacy on Android restores the picker reported in #411", but the code adds `legacy`. The comment is stale and contradicts the assertion two lines below it.

**LOGIC-3 (P3, source): stale path in the implementation note.** The note's regression section (line 331) cites `src/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts`. The file is now under `src/features/library-picker/hooks/__tests__/`.

## Handoffs

- `review-duplication` or docs owner: the version mismatch in the implementation note (56.0.19 vs `~58.0.10`) means its reading of the Android `legacy` branch should be re-verified against the installed version.

## Memory

I found nothing new worth saving.

## WHY lines

- WHY code-review-protocol.md: the task named the LOGIC lens, which points to this protocol. It gave severity and report rules, but not where the picker code is.
- WHY MediaLibrary|getAssetsAsync|CameraRoll: grep for the photo query behind the Upload Photos picker, because the task named no file.
- WHY src/features/library-picker: the grep hit list put the picker hook there. The hook uses expo-image-picker, not a MediaLibrary query.
- WHY useLibraryPhotoPicker.ts: this is the hook that launches the picker, and it contains the `legacy` option.
- WHY useLibraryPhotoPicker.selection.test.ts: it is the test that covers the picker options, so it answers whether any test would catch #411.
- WHY libraryPermission.ts: the picker calls this gate, and I needed to rule out the Android permission flow as the cause.
- WHY git log on the picker hook: the code comment and the test comment disagree about `legacy`, so I needed the history of #411.
- WHY `grep` of `docs` for 411 and `legacy` (package.json, app.json, backlog, run-notes): the git history named `legacy`, and I needed to find the docs that discuss #411.
- WHY 2026-08-01-sprint-camera-implementation.md: the grep hit it for #411, and it holds the dated 2026-10-25 fix entry with the evidence and limits.

(My first `Bash` call tried to read `node_modules/expo-image-picker/package.json`. The hook blocked it and I did not retry.)
