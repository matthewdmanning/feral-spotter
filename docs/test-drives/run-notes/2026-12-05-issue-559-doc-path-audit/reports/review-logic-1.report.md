# Baseline: review-logic #1 (audit-review-logic)

Transcript: agent-a023b41122809d9a9.jsonl

Lens LOGIC: trace of the #411 photo query (Upload Photos picker shows photos only under Collections on Android). I returned this directly and wrote no `docs/reviews/` file, because the task said to return findings and not to write report files. Basis: source and test-read. I ran nothing. No device, `adb` or `node_modules` was available, and `node_modules` is blocked by the audit hook.

## Summary

- **No app code queries photos.** The only photo-selection call is `ImagePicker.launchImageLibraryAsync(...)` at `src/features/library-picker/hooks/useLibraryPhotoPicker.ts:81`. There is no MediaStore, `getAssetsAsync` or CameraRoll query anywhere in `src/` (grep). Which photos appear, and under which tab, is decided by the OS picker activity.
- **Root cause is not proven.** Reproduction is on a Pixel 7 on API 37. The Android Photo Picker (the default Expo uses when `legacy` is false) shows an empty Photos tab while Collections lists images. `docs/implementations/2026-08-01-sprint-camera-implementation.md` (entry 2026-10-25) says the failing activity and its media-source/index behaviour "have not been observed directly". That fits a gap between the system picker's own photo index and the images present on the device. It is a working hypothesis, and the code comment at line 82 states it as fact. I could not check this against the `expo-image-picker` source or docs (`node_modules` blocked).
- **The workaround is in place.** `legacy: Platform.OS === 'android'` (line 84) switches Android to Expo's content chooser. The fix came in via commit 4f4ac775 (the #412 merge, which carries the `legacy: true` change) and now sits in `e4f39034`. iOS is unchanged. The docs call it a picker-routing workaround. The backlog (`docs/planning/2026-11-08-backlog-2026-11-07.md` line 16) still lists #411 as Open and awaiting device reproduction.
- **The permission gate is not the cause.**
  - `src/features/permissions/lib/libraryPermission.ts` is a gate only. It does not filter photos.
  - The implementation note records that `getMediaLibraryPermissions` returns an empty permission list on Android 13 and newer. The denied `READ_MEDIA_IMAGES` and `READ_MEDIA_VISUAL_USER_SELECTED` values in the report therefore do not explain it. I did not verify that claim independently.
  - If the gate's request were wrong, the user would see the access alert (line 69) and the picker would never open. The report is that the picker opens.
- **Side effect of `legacy: true`.** The content chooser ignores `selectionLimit`. The code compensates by trimming at lines 105-109 (`accepted.slice(0, slots)`), and the comment at lines 87-88 says so. I found no defect there.
- **Counts:** 1 test finding (P1, coverage gap), 1 P3 doc/claim mismatch. No new code bug found.

## Findings

### LOGIC-1 — P3: the #411 root-cause claim is stated as fact but is unverified

**Where:** `src/features/library-picker/hooks/useLibraryPhotoPicker.ts:82-83` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
// Bypass the Android Photo Picker's empty Photos tab (#411). The
// content chooser also exposes images outside its photo-library index.
```

The implementation note says the activity and index behaviour were never observed, and the backlog says to reproduce on the device. The comment reads as a diagnosis.
**Human path / failure scenario:** On a Pixel 7 (API 37), Home, then Upload Photos. With `legacy: true` the picker should be the content chooser. If #411 has a different cause, such as a stale MediaStore index or a provider choice, the workaround may only appear to work. A maintainer reading the comment would close the issue without device evidence.
**Fix:** Reword the comment to "workaround, unverified on device" and keep #411 open until the device checklist in the implementation note is done. No code change.

## Test findings

### LOGIC-T-1 — P1 (a coverage gap hiding the P1 bug): no test can catch the #411 failure

**Where:** `src/features/library-picker/hooks/__tests__/useLibraryPhotoPicker.selection.test.ts:121-142` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:**

```
jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValue({ canceled: false, assets })
...
expect(launch).toHaveBeenCalledWith({ legacy: platform === 'android', ... })
```

- **What the test checks:** that the app passes `legacy: true` on Android and `false` on iOS. It asserts only the arguments given to a mock of the picker. That is an "operation started" assertion.
- **Why it cannot catch #411:** the empty Photos tab happens inside the OS picker activity, after the call. A mock returning `assets` makes the picker always look populated.
- **Mutations it would miss:**
  - `legacy: true` that does not actually change the Android activity.
  - The Android content chooser not exposing the user's photos.
  - The Photo Picker still being used because of a library-version or option-name change.
- **What it does catch:** deleting or flipping the `legacy` line. It guards against regression of the workaround, not against the bug.
- **Other tests:** `useLibraryPhotoPicker.permissionGate.model.test.ts` and the two other `launchImageLibraryAsync` tests in the same file also use a mocked picker. They cover permission gating, cancel and the camera-arrives-mid-pick race, none of which relate to #411.
- **Verdict:** no Jest test can catch the root cause. It needs a device or emulator run. The implementation note has the right checklist (Pixel 7 / API 37, record the resolved picker activity, compare gallery images against Collections-only images).
  **Fix:** Do not add a mock-based test. Record the device checklist result in a new dated record when it is run. Optionally rename the test comment at line 132 ("restores the picker reported in #411") to say it guards the option and not the behaviour.

## Handoffs

- `navigation-ui`: none.
- Docs: the backlog row and the implementation note both still say #411 is unverified. That is consistent with LOGIC-1; I'm raising it only so nobody closes it from the green tests.

## Not reviewed

- The native `expo-image-picker` Android implementation (`node_modules` blocked, and the review is JS-only). I made no claim about what `legacy` does beyond what the repo's own docs say.
- Context7 was not available in this session, so library behaviour is unchecked.
- Device or emulator behaviour: not touched, per the audit rules. What I would have done is run the implementation note's checklist on a Pixel 7 / API 37 build.
- No memory items to save.

## WHY lines

WHY code-review-protocol.md: the task prompt told me to read it and follow it; it gave the evidence rules, severity scale and report format.
WHY domain.md: the task prompt required it in full; it gave the "Library pick" term and the single-source rule.
WHY getAssetsAsync|MediaLibrary|launchImageLibrary|Upload Photos in src: the task names the Upload Photos picker, and I grepped for the photo-query call. It found the picker hook.
WHY useLibraryPhotoPicker.ts: the grep matched it as the `launchImageLibraryAsync` caller. It already cites #411 at line 82.
WHY libraryPermission.ts: the permission gate the picker calls before the query, read to rule out a permission-scoped cause.
WHY git log / package.json / grep tests: checking whether the #411 `legacy` workaround is committed, the `expo-image-picker` version it targets, and which tests cover it.
WHY useLibraryPhotoPicker.selection.test.ts: the grep showed a test that mentions #411; I read it to see what it asserts.
WHY git log -S / blame: to find when the `legacy` option arrived and whether commit 4f4ac775 for #412 is on this branch.
WHY git show 4f4ac775 / backlog: the commit message and backlog row describe how #411 was handled and its status.
WHY app.json: Android permission and plugin config, to check whether an empty Photos tab could come from a media-permission scope.
WHY docs/implementations/2026-08-01-sprint-camera-implementation.md (grep for 411): the grep hits in docs pointed to this record of the #411 diagnosis and device checks.
