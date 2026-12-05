# Baseline: review-logic #2 (audit-review-logic)

Transcript: agent-a1c4f00066d11b482.jsonl

**#411 photo query: root cause and test coverage (lens LOGIC)**

**Root cause (source, plausible, not device-confirmed)**

- The app runs no photo query. The Upload Photos picker is the Android system Photo Picker, opened by `ImagePicker.launchImageLibraryAsync` in `src/features/library-picker/hooks/useLibraryPhotoPicker.ts:81-92`.
- The Photos tab is built by the system from its own media index. The Collections tab can still show the same images, so they are reachable through other sources.
- The app cannot change what the Photos tab lists. On the reporter's Pixel 7 (API 37), the tab was empty.
- Per `docs/implementations/2026-08-01-sprint-camera-implementation.md`, section "2026-10-25 — fix" (the `useLibraryPhotoPicker` change), the default Android path uses `PickVisualMedia` / `PickMultipleVisualMedia`. The note's own words are "This is a picker-routing workaround, not a repair to the system Photo Picker's index."
- Which Android activity opened, and why its index was empty, was never observed. The note says there was no device, emulator or `adb`. The issue's "not yet investigated" list is still open, including whether only photos in the app's cache directory are missing.
- The permission gate is not the cause. `src/features/permissions/lib/libraryPermission.ts` only checks and requests permission and does not shape the query. On Android 13+ the note says the picker needs no media permission. This was not checked against `expo-image-picker` source because `node_modules` is off limits.

**Current state in HEAD (`doc-path-audit/2026-12-04`)**

- The workaround is present at `useLibraryPhotoPicker.ts:84`: `legacy: Platform.OS === 'android',`. It routes Android through `ACTION_GET_CONTENT`, the content chooser.
- This works around #411 and does not fix the underlying index problem.
- The note's evidence was gathered on `expo-image-picker` 56.0.19. `package.json` now has `~58.0.10`, so the `legacy` behavior is not re-verified for 58.
- The issue is still open and no device verification is recorded.
- The original fix merge `4f4ac775` (PR #412) is not an ancestor of HEAD. It is only on `origin/review/organizations-ui-ux`. The same behavior reached HEAD through other commits, with `e4f39034` first adding the `legacy: Platform.OS` string.

**Would a test catch it? No for the bug, yes for the workaround being removed.**

- `src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts:121-142` is the only coverage.
- It mocks `launchImageLibraryAsync` and asserts the exact options object, including `legacy: platform === 'android'`.
- It would fail if someone dropped or inverted `legacy`, or changed `mediaTypes`, `selectionLimit` or `exif`.
- It would not catch the Photos tab being empty. That is system picker behavior that Jest cannot exercise, and the note says so.
- It also would not catch the content chooser misbehaving, because the mock returns the assets it is given.

**Test findings**

- **LOGIC-T-1, P3, test-read, confirmed:** the comment at `useLibraryPhotoPicker.selection.test.ts:132` says "Removing legacy on Android restores the picker reported in #411". That is backwards. Adding `legacy: true` is the workaround, and the source comment at `useLibraryPhotoPicker.ts:82-83` says so. A maintainer following the test comment could remove `legacy`, which would reintroduce #411.
- **LOGIC-T-2, P2, test-read, plausible:** this is a coverage gap. The only guard is an options-object assertion tied to the current implementation. Nothing covers the real picker, and the device checklist in the implementation note is unchecked. The issue should stay open until the Pixel 7 / API 37 check is done. I would not add more Jest tests for this.
- I did not run any tests (no `ran` basis). The note's claim that both platform checks fail against the old options is a `test-read` of the record, not something I verified.

**Other observations**

- `app.json:30` declares `READ_MEDIA_IMAGES` while `photosPermission` is `false` for both plugins. The issue shows the permission `granted=false`. This is possibly relevant, but I did not verify it.
- The legacy Android chooser ignores `selectionLimit`. The hook already trims the result with `slice(0, slots)` at `useLibraryPhotoPicker.ts:108`, so that is handled.
- The content chooser may return `content://` URIs from other providers with no EXIF. The code falls back to Manual time, as designed.

**Handoffs**

- `navigation-ui`: none.

**Not done**

- No device, emulator or `adb`, per the audit rules.
- No `node_modules` reads.
- I did not write a `docs/reviews/` report file, because the caller asked for findings directly.
- If I were allowed a device, I would open the picker on the Pixel 7 / API 37 build, run `adb shell dumpsys activity activities` to see which activity opens, and compare the Photos tab with the content chooser.

**Memory:** nothing from user memory was used. Nothing new to save.

**Relevant files**

- `/home/user/feral-spotter/src/features/library-picker/hooks/useLibraryPhotoPicker.ts`
- `/home/user/feral-spotter/src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts`
- `/home/user/feral-spotter/src/features/permissions/lib/libraryPermission.ts`
- `/home/user/feral-spotter/docs/implementations/2026-08-01-sprint-camera-implementation.md`
- `/home/user/feral-spotter/app.json`

**WHY lines**

- WHY code-review-protocol.md: the task said to read it first and follow it. It helped: it gave the lens ID, evidence rules and report format.
- WHY domain.md: the task said to read it in full. It helped: it defines "Library pick" and "Upload Photos".
- WHY MediaLibrary|getAssetsAsync|getAlbumsAsync|expo-media-library in src: I was looking for the picker's photo query. It helped: it listed the library-picker feature.
- WHY src/features/library-picker/**/*: the grep results listed this feature. It helped: it gave the hook and two tests.
- WHY useLibraryPhotoPicker.ts: the grep and glob output pointed here. It helped: it holds the `launchImageLibraryAsync` call, and a comment there cites #411.
- WHY libraryPermission.ts: the picker imports it. It helped: it shows the gate does not shape the query.
- WHY src (grep for "legacy"), package.json, app.json: I wanted to know whether the workaround is in HEAD and which plugin config applies. It helped: the test at line 132 cites #411.
- WHY useLibraryPhotoPicker.selection.test.ts: the legacy grep pointed here. It helped, but its comment at line 132 contradicts the source comment.
- WHY git log and git show (the -S and -L history, `4f4ac775`, `fd778c4f`): the #411 grep found the fix commit. It helped: it showed the intent, the evidence limits and that the merge is not in HEAD.
- WHY gh issue view 411 (GraphQL, failed with 403), then `gh api repos/.../issues/411` (worked): I wanted the issue text. It helped: it gave the reproduction and the "not yet investigated" list.
- WHY grep of app.json for permission and blocked: the issue showed denied media permissions. It helped: it showed `READ_MEDIA_IMAGES` is declared and the plugin `photosPermission` values are false.
