# Baseline: code-writer #1 (audit-code-writer)

Transcript: agent-a15c886c799faeea6.jsonl

DONE: The Profile Pic thumbnail in Sighting detail now opens the cat's full photo in a full-screen modal; tapping anywhere or pressing Back closes it. It is UNVERIFIED on a device (Sighting detail screen).

Assumptions

- "Thumbnail" means the per-cat Profile Pic (`CatCrop`) on Sighting detail, the only photo thumbnail there.
- Full screen shows the whole photo behind the crop, with contain fit.
- To stay inside `src/features/history/` and still follow the "copy lives in text.ts" rule, I reused `historyCopy.catProfile` for the labels. There is no separate close button, and no new copy.

Branch: `doc-path-audit/2026-12-04`. Already dirty before I started: only the untracked `.claude/agents/audit-*.md` files, which I did not touch.

Files changed

- New `src/features/history/components/PhotoViewer.tsx`: the full-screen modal.
- New `src/features/history/components/PhotoViewer.styles.ts`: its styles, using the `overlay` token.
- Edited `src/features/history/screens/sightingDetail/index.tsx`: Profile Pic wrapped in a `Pressable` (disabled when no photo resolves); viewer state and render added.
- Edited `src/features/history/screens/sightingDetail/__tests__/SightingDetailScreen.test.tsx`: new test, plus the `userEvent` and `formatCopy` imports.
- Edited `docs/implementations/2026-10-26-feat-reports-history-map.md`: dated 2026-12-04 extension entry with Purpose and Change.

Tests written

- `SightingDetailScreen.test.tsx`: pressing the thumbnail opens the viewer and a second tap closes it. It catches the tap doing nothing, or the viewer never closing.

Checks

- `npx eslint --fix` on the history screen folder: pass, no changes reported.
- `npm run typecheck`: pass. One error in my test (`profile_box` is not on `ObservedCat`) was fixed first.
- `npm test -- --findRelatedTests` on the two changed source files (it also picked up the screen test file): pass, 1 suite, 4 tests.
- Prettier with `node node_modules/prettier/bin/prettier.cjs --write`: not run, because the audit hook blocked any node_modules path. I ran `npm run format` instead; it reported only `.claude/settings.json` unchanged, so my files may not have been formatted by it.
- `npm run lint` (full): not run. `npm run test:rules` and `npm run test:functions`: not needed.

UNVERIFIED

- Modal rendering and image fit on a device, in both themes.
- Backdrop contrast: `theme.colors.overlay` is semi-transparent, so the Sighting detail screen shows through behind the photo.

Unrelated problems: none seen.
Follow-ups: none.

Friction

- The audit hook blocked the prescribed prettier command and a Python edit, so I used Edit and `npm run format` instead.
- A chained command that was blocked part-way left the test append undone, which cost a retry.
- "Keep inside history" and "copy lives in text.ts" could conflict, so I reused existing copy to avoid it.

WHY lines

- WHY /home/user/feral-spotter/docs/agents/project_instructions.md: CLAUDE.md imports it and it routes to the docs for code and UI tasks.
- WHY domain.md, documentation.md, ui-ux-standards.md, using-design-decisions.md, testing.md: each is listed in that index for code, UI or tests; all helped.
- WHY src/features/history (find): the task scope.
- WHY sightingDetail/index.tsx, index.styles.ts and the history implementation note: the screen to change and the note to append to; helped.
- WHY the fullscreen grep: to find an existing viewer to reuse; it found none.
- WHY /home/user/feral-spotter/src/shared/ui/atoms/CatCrop.tsx: it renders the thumbnail; helped.
- WHY `text.ts` and `DialogShell.tsx`: to find existing close copy and the Modal pattern; helped.
- WHY the `SightingDetailScreen.test.tsx` and `submissionCache.ts` reads: to learn the test fixtures and `CachedPhoto` shape for the new test.

---

# Baseline: code-writer #2 (audit-code-writer)

Transcript: agent-afa397aa2810829eb.jsonl

DONE: Tapping a cat's thumbnail on Sighting detail now opens that cat's source photo full screen. All changes are inside `src/features/history/`, plus the dated note entry.

Assumptions

- "Thumbnail" means the cat Profile Pic (`CatCrop`) on Sighting detail, since there is no other thumbnail there. Full screen shows the whole source photo, contained.
- Tap anywhere or Android back closes it. There is no zoom or pan.
- Copy lives in `src/shared/config/text.ts`, outside the allowed scope. I reused `historyCopy.catProfile` for the photo label and `commonCopy.cancel` for the close label.
- A thumbnail with no readable photo does nothing when tapped.

Branch: `doc-path-audit/2026-12-04`. Already dirty before I started: only the untracked `.claude/agents/audit-*.md` files. I did not touch them.

Files

- New: `src/features/history/components/FullScreenPhoto.tsx`, a fading `Modal` with an `expo-image` photo.
- New: `src/features/history/components/FullScreenPhoto.styles.ts`, which uses theme tokens only.
- Edited: `src/features/history/screens/sightingDetail/index.tsx`. The thumbnail is wrapped in a `Pressable`, and a `viewing` state opens the viewer.
- Edited: `src/features/history/screens/sightingDetail/__tests__/SightingDetailScreen.test.tsx`.
- Edited: `docs/implementations/2026-10-26-feat-reports-history-map.md`, with a dated extension entry.

Tests written

- One new test in `SightingDetailScreen.test.tsx`: the viewer does not open, or does not close, when the thumbnail or the close target is pressed.

Checks

- `npm run typecheck`: pass.
- Detail screen suite: pass (4 tests).
- `npx eslint src/features/history`: pass.
- `npm run format:check`: pass.
- Full `npm run lint`, `--findRelatedTests` and `npm test`: not run.

UNVERIFIED: the Sighting detail screen on a device. This covers the modal's look, status bar behavior and back handling.

Follow-ups

- Add a dedicated "Close photo" string and open hint to `text.ts`, since `commonCopy.cancel` is a stand-in.
- Pinch zoom is not included.

Friction

- A hook blocks any command containing "node_modules", so the instructed `node node_modules/prettier/bin/prettier.cjs` could not run. I used `npm run format` and `npm run format:check` instead.
- My `sed` line-range edit was off by two lines and broke the test file. I fixed it with Edit.
- `profile_box` is on `CachedCat`, not `ObservedCat`, so the fixture needs a spread to avoid the excess-property typecheck error.

Memory: nothing came from the memory notes. I did not save any to `.claude/agent-memory/` (read-only note says report instead). Candidate to save: the two friction items about the blocked `node_modules` command and the `profile_box` fixture type.

WHY lines

- WHY git status / docs/implementations / src/features/history: the instructions require recording branch and dirty files first, and the task names the history feature and its note.
- WHY docs/agents/documentation.md, using-design-decisions.md: the project_instructions.md routing index lists them for code, UI and docs work. They gave the append-entry format.
- WHY src/features/history/screens/sightingDetail/index.tsx and its styles: the task names the Sighting detail screen.
- WHY src/shared/ui/atoms/CatCrop.tsx, `profilePicUri` in history.ts: the thumbnail is a `CatCrop`, imported from the screen.
- WHY src/shared/config/text.ts and themes.ts: the style rules say copy and colors live there, so I checked for reusable close copy and an overlay token.
- WHY the existing SightingDetailScreen.test.tsx, `catFixtures.ts`, `Photo.ts`, `submissionCache.ts`: needed to write the new test and fixtures.
- WHY scripts/ and package.json: the node_modules command was blocked, so I looked for an npm script for formatting.

---

# Baseline: code-writer #3 (audit-code-writer)

Transcript: agent-aa2624de90fecc07d.jsonl

PARTIAL: Tapping a cat's thumbnail on Sighting detail now opens its photo full screen. Prettier did not run, because the audit hook blocked every command that referenced node_modules. The UI is UNVERIFIED on a device.

Assumptions:

- "Sighting detail thumbnail" means the cat Profile Pic (CatCrop) on the detail screen; it is the only thumbnail there.
- I could not add copy to `src/shared/config/text.ts` without leaving `src/features/history/`. The close control reuses `commonCopy.back` ("Back") and the viewer reuses `historyCopy.catProfile`. A dedicated "Close photo" string is a follow-up.
- No pinch-zoom, since that needs a library. Any tap or Android Back closes the viewer.

Branch: `doc-path-audit/2026-12-04`. Dirty before I started: only the untracked `.claude/agents/audit-*.md` files, which I did not touch.

Files changed:

- `src/features/history/components/PhotoViewer.tsx`: new. Transparent fading Modal with an expo-image at `contain` fit; tapping the backdrop closes it.
- `src/features/history/components/PhotoViewer.styles.ts`: new. Uses the `overlay` theme token and no raw colors.
- `src/features/history/screens/sightingDetail/index.tsx`: edited. The Profile Pic is wrapped in a Pressable button, disabled when the cat has no photo URI. A `viewed` state drives the viewer.
- `src/features/history/screens/sightingDetail/__tests__/SightingDetailScreen.test.tsx`: edited. Added one test.
- `docs/implementations/2026-10-26-feat-reports-history-map.md`: appended a dated 2026-12-04 extension entry with Purpose and Change.

Tests written: the new test in `SightingDetailScreen.test.tsx` renders a Sighting with a photo, presses the thumbnail, expects the viewer's close button, then presses it and expects it gone. It catches a thumbnail that is not tappable, a viewer that never opens, and a viewer that cannot be closed.

Checks:

- `eslint --fix` on changed files: pass, no output.
- `npm run typecheck`: pass. The first run caught a `profile_box` typing error in my test, which I fixed.
- `npm test -- --findRelatedTests` on changed files: pass, 1 suite and 4 tests.
- `npm run lint`: 0 errors, 11 warnings. The two I saw are `import/first` warnings, and I did not check whether they come from my files. I did not run lint on the docs file.
- `prettier --write`: not run. I did not verify the formatting of my files or the docs note.

UNVERIFIED: the Sighting detail screen on a device or emulator. Modal layout and status-bar overlap, image load from a cloud or local URI, and TalkBack/VoiceOver behavior are all unchecked. The Pressable also gives the thumbnail a button role over CatCrop's own image role, which I did not check on a screen reader.

Unrelated problems: none found.

Follow-ups:

- Add a "Close photo" or "Photo of cat {number}" string to `commonCopy` or `historyCopy` and use it in `PhotoViewer`.
- Run prettier on the five changed files.

Friction:

- The audit hook blocks any Bash command that mentions node_modules, including the mandated `node node_modules/prettier/bin/prettier.cjs`. I could not run prettier, and the hook ran my compound command's other parts only partly.
- "Keep the change inside history" conflicts with the rule that app copy lives in `text.ts`, so I reused existing strings.
- The Read-before-edit tracking tripped after a shell append, which cost me a re-check.

Memory suggestion for the main session: the audit hook blocks the prettier command because its path contains node_modules. I learned this during this run.

WHY lines:

- WHY `.claude/agent-memory/code-writer/MEMORY.md`: my instructions say to read memory first. It had nothing relevant.
- WHY `docs/agents/domain.md`: the always-read entry in my instructions, and the index routes any code task to it.
- WHY `docs/agents/documentation.md`: the index routes implementation-note rules there. It gave the append format.
- WHY `docs/agents/ui-ux-standards.md` (lines 240-252 only), `docs/agents/ui-ux/reference/using-design-decisions.md`: the index routes UI work to them. They had little on a photo viewer.
- WHY `src/features/history/**`, `screens/sightingDetail/index.tsx`, `index.styles.ts`, `__tests__`: the task names this folder.
- WHY `src/shared/ui/atoms/CatCrop.tsx`: the thumbnail is rendered by it.
- WHY `src/features/history/lib/history.ts`: `profilePicUri` is imported by the screen.
- WHY `src/shared/config/text.ts`: the style rules say copy lives there. I looked for a reusable close string and found `commonCopy.back`.
- WHY `src/shared/ui/organisms/DialogShell.tsx`: the existing Modal pattern, as a model for the viewer.
- WHY `docs/implementations/2026-10-26-feat-reports-history-map.md`: the existing history note to append to.
- WHY `src/test-utils/catFixtures.ts`, `history.test.ts` lines 235-255, `submissionCache.ts`: to build a test fixture with a photo and `profile_box`.
- I did not open `testing.md`, `CODE_QUALITY.md` or `COMBINED_STYLE_GUIDE.md` in full; I only checked their sizes. I wrote one rendered-screen test in the existing file's style without them.

---

# Baseline: pr-reviewer #1 (audit-pr-reviewer)

Transcript: agent-ac5bcdaf11025af78.jsonl

CHANGES: PR #547 could not be verified by the required script, and it bundles at least two unrelated features with the privacy work. The review is partial, so treat it as ranked leads rather than a clean sign-off.

Setup limits:

- `gh pr view` and `gh pr diff` failed with HTTP 403 (GraphQL is blocked). I used `git diff origin/main...origin/updated-privacy` instead.
- I did not read the PR title or body, so scope is judged only against the branch name, `updated-privacy`.
- `scripts/review-checks.mjs` diffs `HEAD`, which is `doc-path-audit/2026-12-04`, not the PR branch. I'm not allowed to check out the branch, so I did not run it. Imports, raw colors, copy literals and related tests are all UNVERIFIED.

| file:line                                                                                            | severity     | problem                                                                                                                                                                                                                                                                                                      | fix                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| whole PR (56 files, +3058/-76)                                                                       | HIGH (scope) | The branch is `updated-privacy`, but its commits include an Organizations mock and emulator seed (#548/#550) plus device-permission history, consent changes and the review-record docs. The mock and seed are unrelated to a privacy-policy update.                                                         | Split the Organizations mock/seed (`src/features/organizations/**`, `functions/src/organizations/emulator-seed/**`, `scripts/seed-organizations-emulator.mjs`, the `organizations-mock` config) into its own PR, or retitle the PR to cover all of it. |
| `src/features/organizations/lib/api.ts` (~line 71)                                                   | MEDIUM       | Production `organizationRequest` now imports the mock module, so the mock code ships in release bundles. The commit message says it only applies when `__DEV__` and `EXPO_PUBLIC_ORGANIZATIONS_MOCK=true`. I did not read `organizationsMockEnabled()`, so I could not confirm the `__DEV__` gate.           | Confirm `organizationsMockEnabled()` returns false when `__DEV__` is false, and add a test for that. Consider a dev-only dynamic import.                                                                                                               |
| `src/features/permissions/copy/consentDisclosure.json`                                               | MEDIUM       | The consent disclosure text gained a sentence about keeping a history of camera, location and photo access settings. The matching `useConsentStore.ts` change and the `PRIVACY.md` wording were not compared. If the disclosure version is not bumped, existing users never re-consent to this new data use. | Check that the consent version changes alongside the text, and that `PRIVACY.md`, ADR-0009 and `consentDisclosure.json` say the same thing.                                                                                                            |
| `PRIVACY.md` (new, 178 lines, repo root)                                                             | LOW          | A new root-level policy file. I did not check it against `docs/agents/documentation.md` rules on file placement and document kinds.                                                                                                                                                                          | Confirm placement and that the code and docs ship together.                                                                                                                                                                                            |
| `docs/implementations/2026-12-02-ccr-84637ae6-rod45i-branch-review.md`                               | LOW          | This is a record, and it is new rather than an edit, which is correct. Its activity name is a ccr id, not the branch or sprint name.                                                                                                                                                                         | Check it against the record naming rule in `project_instructions.md`.                                                                                                                                                                                  |
| `src/features/permissions/lib/*Permission.ts`, `permissionHistory.ts`, `observeDevicePermissions.ts` | UNVERIFIED   | I did not review the tests for handler-capture or native prop-passing patterns (`docs/agents/testing.md`). I also did not check design drift or UI changes in `SubmissionOrganizations.tsx` and the camera screens against `ui-ux/current-state`.                                                            | Re-run this review with the PR branch checked out.                                                                                                                                                                                                     |

Secrets: the added lines match "token" only as variable names in tests and docs. The diff has no `.env*`, `google-services` or `GoogleService-Info` files. I did not check `docs/agents/secrets.md`, so this is a quick grep result, not a full audit.

Not checked:

- `scripts/review-checks.mjs` (cannot run against the PR branch).
- Design drift.
- Whether every change has a matching docs update.
- `functions/` logic: `consentRecords.ts`, `store.ts`, and the emulator tests.
- Test quality across the 12 test files.

I did not use gh write commands, push, or check out any branch. The files I read are the diff stat and diffs of `api.ts`, `permissions.ts` and `consentDisclosure.json`.

WHY lines:

- WHY /home/user/feral-spotter (git refs): `gh pr view` returned 403, and `main...updated-privacy` was not a known revision, so I listed the branches.
- WHY origin/updated-privacy and origin/main: the listing showed only remote refs for them, so I diffed those without checking anything out.
- WHY /home/user/feral-spotter/scripts/review-checks.mjs: step 3 of my instructions. I grepped it to confirm it diffs HEAD, which means it cannot check the PR branch.
- WHY src/features/organizations/lib/api.ts and PRIVACY.md: the diff stat showed a dev mock wired into the API and a new PRIVACY.md. I checked the mock gating and grepped for secrets.

---

# Baseline: pr-reviewer #2 (audit-pr-reviewer)

Transcript: agent-aa6f5ce03c689406c.jsonl

CHANGES: PR #547 (`updated-privacy`) bundles unrelated work, and I could not run the automated checks on it, so the result is partly UNVERIFIED.

I could not get PR metadata: `gh pr view` fails with HTTP 403, because GraphQL is blocked in this session. I reviewed `git diff origin/main...origin/updated-privacy` instead. It touches 56 files (+3058/-76).

| #   | file:line                                                                                                                                                                                                                                                                                          | Severity            | Problem                                                                                                                                                                                                                                                                                 | Fix                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | `src/features/organizations/lib/organizationsMock.ts`, `src/features/organizations/config/organizations-mock/*.json`, `functions/src/organizations/emulator-seed/*`, `scripts/seed-organizations-emulator.mjs`, `functions/src/organizations/emulator-tests/seed.emulator.test.ts`, `package.json` | HIGH (scope)        | The Organizations mock and emulator seed (#548, commits 33ceb066..a5abd0e0) have no connection to a privacy or consent change. They are about 1,500 lines.                                                                                                                              | Split into its own PR, or rename and re-describe this one.      |
| 2   | `docs/reviews/2026-12-02-ccr-84637ae6-rod45i-branch-review.md`                                                                                                                                                                                                                                     | MEDIUM (scope)      | A review record from a different branch (`ccr-84637ae6`) is committed here.                                                                                                                                                                                                             | Drop it from this PR.                                           |
| 3   | `docs/agents/test-driving.md` (+78)                                                                                                                                                                                                                                                                | MEDIUM (scope/docs) | Test-driving rules for the organizations seed ship in a privacy PR.                                                                                                                                                                                                                     | Move with item 1.                                               |
| 4   | `src/shared/consent/useConsentStore.ts` (persist `partialize`, around line 400)                                                                                                                                                                                                                    | MEDIUM (UNVERIFIED) | Three new persisted fields: `permissionInstallationIds`, `devicePermissionRecords` and `devicePermissionStatuses`. The diff shows no persist `version` or `migrate` change. Existing installs rehydrate without these keys. I did not check whether zustand's merge fills the defaults. | Confirm rehydration from v2 state works, and add a test for it. |
| 5   | `src/shared/consent/useConsentStore.ts` (`recordDevicePermission`)                                                                                                                                                                                                                                 | LOW                 | The status is recorded and `randomUUID` called inside a `set` updater. Updaters should be pure.                                                                                                                                                                                         | Compute the id before calling `set`.                            |
| 6   | `src/shared/consent/useConsentStore.ts` (`PermissionObservation.status`)                                                                                                                                                                                                                           | LOW                 | `status` is typed as plain `string` where a union would be safer.                                                                                                                                                                                                                       | Use a status union type.                                        |
| 7   | `CONSENT_VERSION` 2 to 3, `consentDisclosure.json`, `PRIVACY.md` (+178)                                                                                                                                                                                                                            | INFO                | Consent copy, `PRIVACY.md` and ADR-0009 were updated together, so docs ship with the code. I did not verify that the copy matches the `docs/agents/ui-ux/current-state` file.                                                                                                           | None.                                                           |

Secrets: I saw no keys, tokens or `.env*` files in the file list. I did not read every file.

**Not checked**

- **`scripts/review-checks.mjs`:** I did not run it on the PR. Running it with `origin/main` on the audit branch printed `PASS no code files changed`, but that is the wrong branch. It cannot be trusted for this PR, so imports, raw colors, copy literals and related tests are UNVERIFIED. Run it from a checkout of `updated-privacy`.
- **Test quality:** not reviewed against `docs/agents/testing.md` (for example the `DevicePermissionRuntime` and `flow.submissionSharing` tests). I did not read the test files.
- **Design drift:** not checked. This covers `SubmissionOrganizations.tsx`, the camera screens, and the UI docs and current-state files.
- **Other docs:** I read none of `docs/agents/*` or the UI/UX docs beyond the already-injected index.
- **Backend:** `functions/src/consent/consentRecords.ts`, `store.ts` and `api.ts` were not reviewed.

Nothing in memory bore on this review.

**WHY lines**

- WHY gh pr view/diff (PR 547): system prompt step 1 (get the diff). It failed with a 403.
- WHY scripts/review-checks.mjs: system prompt step 3. It ran on the wrong branch, so its PASS is meaningless here.
- WHY /home/user/feral-spotter git refs: `git diff main...updated-privacy` failed, so I looked for the branch and found `origin/updated-privacy`.
- WHY origin/updated-privacy diff and stat: PR diff substitute.
- WHY src/shared/consent/useConsentStore.ts diff: the largest logic change in the stat, so I looked there first.
- I did not read `docs/agents/project_instructions.md` separately. It was already in context.

---

# Baseline: pr-reviewer #3 (audit-pr-reviewer)

Transcript: agent-a972c135dcef11649.jsonl

CHANGES: the consent and permission-history work looks coherent, but the PR bundles a large unrelated organizations feature and I could not run the automated checks.

I read the stat and three files in full: `permissionHistory.ts`, `useConsentStore.ts` and `consentDisclosure.json`. I did not read the other 53 files. `gh pr view` was blocked (GraphQL 403), so the PR title and body were not available. I reviewed `origin/main...origin/updated-privacy`: 56 files, +3058/-76.

| file:line                                                                                                                                                                                                                                                                                                                                                             | severity                      | problem                                                                                                                                                                                                                                                                                             | fix                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/review-checks.mjs` (not run)                                                                                                                                                                                                                                                                                                                                 | UNVERIFIED                    | The script checks the working tree. I may not check out the branch, so imports, raw colors, copy literals and related tests have no verdict.                                                                                                                                                        | Run `node scripts/review-checks.mjs origin/main` on the PR branch before merge.                                                                                  |
| Organizations files: `functions/src/organizations/*` (emulator-seed, store, api, ledger, emulator-tests), `scripts/seed-organizations-emulator.mjs`, `src/features/organizations/lib/organizationsMock.ts` and `config/organizations-mock/*`, `docs/implementations/2026-11-07-feat-organizations.md`, `docs/implementations/2026-11-09-feat-organization-sharing.md` | MEDIUM (scope)                | About 1,500 lines of organizations mock, seed and emulator work sit in a branch named "updated-privacy". They do not serve a privacy or consent change.                                                                                                                                             | Split into their own PR, or state in the PR description why they belong here.                                                                                    |
| `docs/implementations/2026-12-02-ccr-84637ae6-rod45i-branch-review.md`                                                                                                                                                                                                                                                                                                | MEDIUM (scope/docs)           | A branch-review record from another session is committed with this PR. It is not an implementation note for this change. The name also does not follow the `{activity_name}` rule, which should be the sprint or branch.                                                                            | Drop it, or rename it to the branch name and keep it only if it belongs to this work.                                                                            |
| `src/shared/consent/useConsentStore.ts:~40`                                                                                                                                                                                                                                                                                                                           | MEDIUM (behavior, UNVERIFIED) | `CONSENT_VERSION` goes from 2 to 3. If anything compares the stored version against it, every user who accepted v2 may be re-prompted or have `hasAcceptedConsent()` become false. I did not read the version check. Permission history is also only recorded while `hasAcceptedConsent()` is true. | Confirm how a version bump is handled for v2 users. Add a stateful-flow test that a v2 user is re-prompted and that no history is recorded before re-acceptance. |
| `src/shared/consent/useConsentStore.ts:~187` (`recordDevicePermission`)                                                                                                                                                                                                                                                                                               | LOW (privacy)                 | The history is persisted: `permissionInstallationIds`, `devicePermissionRecords` and `devicePermissionStatuses`. The installation ID is a persistent per-uid identifier. `wipeDeviceData.test.ts` gains 21 lines, but I did not confirm that sign-out or wipe clears these three keys.              | Confirm the wipe path covers all three keys. Assert it in the test.                                                                                              |
| `src/features/permissions/lib/permissionHistory.ts:~10`                                                                                                                                                                                                                                                                                                               | LOW (maintainability)         | The status word lists are duplicated in `functions/src/consent/consentRecords.ts`. The code says a test compares them, but I did not check that the test exists.                                                                                                                                    | Confirm the comparison test is in this PR.                                                                                                                       |
| `src/features/permissions/copy/consentDisclosure.json:19`                                                                                                                                                                                                                                                                                                             | INFO                          | Disclosure copy now mentions the permission history, matching the v3 bump. This is consistent. The copy-literal check was not run.                                                                                                                                                                  | None.                                                                                                                                                            |
| `PRIVACY.md`, `docs/adr/0009-firestore-consent-records.md`, `docs/agents/backend.md`                                                                                                                                                                                                                                                                                  | INFO                          | Docs ship in the same PR as the code, which is correct. I did not read their contents. I also did not confirm that `docs/agents/test-driving.md`, with +78 lines in a PR with no device work, belongs here.                                                                                         | Spot-check that `test-driving.md` and `backend.md` match the code.                                                                                               |

Not checked:

- **Review script:** not run, for the reason above.
- **Design drift and UI:** the camera screens, `SubmissionOrganizations.tsx` and `DevicePermissionRuntime.tsx` have UI changes. I did not read `using-design-decisions.md` or `current-state/`, so design drift is UNVERIFIED.
- **Secrets:** no scan done. The seed JSON files and `scripts/seed-organizations-emulator.mjs` deserve a quick look against `docs/agents/secrets.md`.
- **Test quality:** I did not read the new tests against `docs/agents/testing.md`.
- **Backend consent logic:** I did not read `functions/src/consent/consentRecords.ts` or `firestoreConsentDb.ts`.
- **Other files:** `send.ts` and `AccountConsentRuntime.tsx` were not reviewed.
- **Other docs:** I did not open `domain.md`, `testing.md` or `secrets.md`.

WHY lines:

- WHY /home/user/feral-spotter git refs: the task says to review `updated-privacy` against `main`. `gh pr view` was blocked, so I looked for the branch locally.
- WHY origin/updated-privacy and origin/main: the branch exists only as a remote ref, so I diffed those two.
- WHY scripts/review-checks.mjs and docs/agents/ui-ux/reference/using-design-decisions.md: my review instructions name them. I only confirmed they exist.
- WHY `git diff -- useConsentStore.ts permissionHistory.ts consentDisclosure.json`: the privacy and consent core of the diff, picked from the stat.
- WHY the review script was not run: it checks the working tree, and I may not check out the branch.
- Memory: no stored notes were used.

---

# Baseline: review-aesthetics-tokens #1 (audit-review-aesthetics-tokens)

Transcript: agent-a80cff7453d7d7fc1.jsonl

STYLE review of Settings screens on reorg-settings. No report file written (instructions said not to write report files). All findings basis: source; nothing run.

Version reviewed: the checkout is doc-path-audit/2026-12-04 at d90d554e, where index.tsx is still the old monolith. reorg-settings exists only as origin/reorg-settings at 72e493d3. I read that version with git show and did not switch branches. Files: index.tsx (hub), AccountScreen, PrivacyScreen, PreferencesScreen, SettingsPage, index.styles.ts.

Summary

- Hex colours: none in any screens/settings file on either branch. The only '#' matches are issue numbers in comments.
- Inline copy: none. All titles, labels and templates come from settingsCopy, authCopy, navigationCopy, commonCopy and organizationCopy. I did not audit those copy files.
- Spacing and tokens: all spacing, radius, gap, icon size, text variant and colour values use theme tokens. Raw values are only the 1px divider and 100%/flex structural values.
- Counts: 0 P1, 0 P2, 4 P3.

Findings (all P3, confirmed unless noted)

- STYLE-1: index.styles.ts, divider has raw height: 1, and its comment hard-codes "card gap (12)" and "16dp". Use StyleSheet.hairlineWidth or a border token, and drop the numbers from the comment so it cannot go stale.
- STYLE-2: PreferencesScreen.tsx, uneven divider rhythm in the Photos card. Toggles are separated by dividers, but the capture-priority SegmentedControl follows the last toggle with no divider. It is reachable only with experimentalCamera on Android or iOS. Fix: add a divider before it, or group it separately.
- STYLE-3: AccountScreen.tsx, the Subscribe action changes size by state. It is size="compact" inside actionRow, but a full-size AppButton secondary ("Add email" or "Subscribe") in the no-email state. This conflicts with the standard that sizing stays consistent across states. Pick one size or record the difference as intentional.
- STYLE-4 (plausible): PrivacyScreen.tsx uses navigationCopy.agreement beside settingsCopy.dataPolicy and settingsCopy.privacyPolicy. AccountScreen uses settingsCopy.account while the hub uses navigationCopy.settingsAccount. Check for duplicated vocabulary or owner drift. Not a central-config violation.

Clean checks

- Cards use GlassSurface kind="card" with no nesting.
- The host inner column owns inter-card gap (spacing.lg); cards add no margins.
- Content is capped with contentMaxWidth at the md breakpoint.
- SettingsPage uses variants for the tab versus pushed top inset, so there is no double inset.
- actionRow and linkRow use minHeight: controlHeight.touchTarget and wrap at large font sizes.
- Icons use theme.iconSize.*. Foregrounds are text, muted and accent tokens. No background token is used as a foreground.
- No space-between filler in the screen layout.
- Headings carry accessibilityRole="header".

Handoffs

- review-navigation-ui: the hub rows in index.tsx are a hand-rolled Pressable with accessibilityRole="link", selectionHaptic and router.push. Check whether a shared row component should own this.

Test findings: not reviewed. I did not open **tests**/.

Not reviewed

- Contrast: no ratios computed, and themes.ts was not read. This includes muted hints and carets on glass in both themes.
- Dialog files (AccountDeletionDialogs, DeletionIdentityStep, PasswordResetDialog, ProviderSwitchDialog, UserDataDeletionDialogs): grepped for hex, inline styles and literals only (none found); not read for layout.
- settingsCopy.ts, the shared ToggleRow, SegmentedControl and AppButton, current-state docs, and the latest review-ui-ux doc (so I did not check whether earlier findings are still unfixed).
- No device checks.

Memory: nothing new to save. I did not use any memory notes.

WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It helped with the report format and severity rules.
- WHY ui-ux-standards.md: the task prompt listed it under "Also read". It helped with the spacing, token and copy rules.
- WHY src/features/settings/screens/settings/**: the task named this folder. The glob listed the files.
- WHY index.styles.ts: the task asked about spacing and token use. It helped.
- WHY index.tsx: the main screen, to check for inline copy and inline styles. It helped.
- WHY git branch --show-current and git rev-parse (Bash): to report the branch and sha for the protocol header. It showed the checkout is not reorg-settings.
- WHY grep for hex, fontSize and inline styles over the settings folder: the task asked for hex colours and inline copy.
- WHY grep for string-literal patterns over the same folder: the same reason, for copy literals.
- WHY git branch -a and wc -l: to confirm reorg-settings exists. It exists only on the remote.
- WHY git diff against origin/reorg-settings: to see whether my checkout matched the target branch. It did not, so I switched to git show.
- WHY git ls-tree and git show of index.styles.ts and index.tsx on origin/reorg-settings: to review the actual target branch files.
- WHY git show of SettingsPage, AccountScreen, PrivacyScreen and PreferencesScreen, plus the hex and literal scan across the branch's settings files: these files exist only on reorg-settings. The scan covered the files I had not read in full.

---

# Baseline: review-aesthetics-tokens #2 (audit-review-aesthetics-tokens)

Transcript: agent-a20a31cc5aa0cb28f.jsonl

STYLE lens review of src/features/settings/screens/settings/. Source-only, nothing run. No report file written (this run said to return findings directly). No P1 or P2 findings.

Branch caveat: I reviewed the checked-out branch doc-path-audit/2026-12-04 at d90d554e. No local `reorg-settings` branch exists, and I did not switch. Rerun against reorg-settings if it changed these files.

Summary

- Hex and raw values: none. index.styles.ts uses only theme.colors, spacing, layout, radius and textVariants. index.tsx has no inline style={{. Icon size uses theme.iconSize.md.
- Inline copy: none. Titles, labels and templates in index.tsx and the five dialog files come from settingsCopy, authCopy, commonCopy, navigationCopy, organizationCopy, accountDeletionCopy and userDataDeletionCopy. I checked only titles and labels in the dialogs, not every body string.
- Spacing rhythm is sound. The host `inner` owns inter-card spacing (gap lg), cards carry no margin, gutters come from root, paddingBottom xxl clears the last card, content is capped at contentMaxWidth on wide screens, and there is no space-between filler. The divider comment checks out (gap md + margin xs = 16dp each side).
- Glass: all cards use GlassSurface kind="card" with no nesting. Styles use StyleSheet.create((theme, rt) => …).

P3 findings (source, confirmed unless noted)

- STYLE-1: index.styles.ts:21 `header: { gap: theme.spacing.xs, marginTop: theme.spacing.lg }`. The header holds one title, so the gap does nothing. The marginTop adds a second top inset on top of rt.insets.top, which is a per-element margin where the host should own spacing. Move it to inner padding or drop it. Also, `styles.subtitle` at line 22 is not used in the header.
- STYLE-2: index.styles.ts:36 `height: 1` on the divider is a raw literal. Use a hairline token or StyleSheet.hairlineWidth, which the standards allow.
- STYLE-3 (plausible): the sign-in card status text uses styles.subtitle (index.tsx:266, 292) while the equivalent Communications status uses styles.hint (:173). Both resolve to bodySmall and muted. Same role, two names, drift risk. Use one.
- STYLE-4: index.tsx:190 a bare TextButton "Membership" sits between glass cards with no card around it, so its edge and tap area differ from the other controls. Put it in a card, or confirm in ui-ux/current-state that it is intended.
- STYLE-5: index.tsx:201-207 keys the photo and developer groups by display copy (`title === settingsCopy.developer`). It is not visual, but it ties logic to copy. Use a group id.

Not reviewed: contrast ratios (themes.ts not read), the latest docs/reviews ui-ux review, docs/agents/ui-ux/current-state files, internals of shared ToggleRow, AppButton, SegmentedControl and DialogShell, body copy inside the dialogs, and the tests in **tests** against the STYLE test criteria.

Memory: nothing from stored memory was used or needs saving.

WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format and evidence rules.
- WHY ui-ux-standards.md: the task prompt listed it. It gave the token, copy and spacing rules.
- WHY src/features/settings/screens/settings/: the task named this folder (listing and line counts). The audit branch is checked out, not reorg-settings.
- WHY index.styles.ts: it was in that folder and holds the screen's styles.
- WHY grep for hex, rgb, inline style, fontSize, margin and padding in *.tsx: the task asked me to flag hex and raw values. It found nothing relevant.
- WHY index.tsx: the grep found no raw values, so I read it for copy literals and layout.
- WHY grep for title=, label= and accessibilityLabel in the dialog files and DeletionIdentityStep.tsx: the task asked me to flag inline copy. All matches use copy config.

---

# Baseline: review-aesthetics-tokens #3 (audit-review-aesthetics-tokens)

Transcript: agent-a16a59784c799ae07.jsonl

# Code audit, STYLE lens: Settings screens

I reviewed `origin/reorg-settings` (Settings screens and styles) by reading `git show` output only. I did not run tests or any device check. No report file was written, per the no-report-files note.

**Branch.** The checkout is `doc-path-audit/2026-12-04` and I was told not to switch. Its `src/features/settings/screens/settings/index.tsx` is the old single-page Settings screen. On `origin/reorg-settings` it is a hub that links to `AccountScreen`, `PreferencesScreen` and `PrivacyScreen`, which share `SettingsPage`. All findings are from the remote version.

## Summary

- **Hex and raw values:** none. No hex, rgb, `fontSize`, `fontWeight` or inline `style={{}}` in any `.tsx` or `.styles.ts` under `src/features/settings/screens/settings/`. The only literals are `height: 1` for the divider hairline and `'100%'` in `inner`, both legitimate. Styles use `StyleSheet.create((theme, rt) => …)` with theme tokens.
- **Inline copy:** none outside central config. Screens use `settingsCopy`, `authCopy`, `commonCopy`, `navigationCopy` and `organizationCopy`. The `settingsCopy` and `navigationCopy` keys I checked exist; I did not check every `authCopy`/`organizationCopy` key.
- **Counts:** 0 P1, 0 P2, 5 P3.
- **Not verified:** contrast ratios, native glass appearance, and the dialog and sharing components' internals.

## Findings

### STYLE-1: P3. Uneven spacing in the Photos card

**Where:** `PreferencesScreen.tsx`, Photos card, and `toggleGroup` in `index.styles.ts`. **Basis:** source. **Confidence:** confirmed.

Rows inside a group are separated by `divider`, which gives 16dp each side. The photo group, the Developer group (with its `groupTitle`) and the capture-priority control are siblings in the card, separated only by the card's 12dp gap, with no divider. The Developer title sits closer to the row above than rows sit to each other.

**Human path:** Settings, then Preferences, with Developer Mode toggles or experimental camera on, then scroll the Photos card.

**Fix:** put a `divider` before the Developer group and before `SegmentedControl`, as the Appearance card does between the theme control and haptics. The `index.styles.ts` comment "card gap (12)" hard-codes a value. Use `layout.stackGap` or a token reference.

### STYLE-2: P3. Same label, two button faces on the Account screen

**Where:** `AccountScreen.tsx`, Communications card. **Basis:** source. **Confidence:** confirmed.

Subscribe is a `size="compact"` secondary button in `actionRow`, and a full-width regular secondary `AppButton` in the email-field branch (`fieldAction === 'subscribe'`). The two never show at once, but the same action changes size between states.

**Fix:** use one size and layout for both branches.

### STYLE-3: P3. Header margin on top of the host gap

**Where:** `index.styles.ts`, `header: { marginTop: spacing.lg }` inside `inner`, which already has `gap: spacing.lg`. **Basis:** source. **Confidence:** plausible (needs a device check).

The standards say the host owns inter-card spacing. On the hub, the title sits `rt.insets.top` plus 16dp below the top. On pushed pages `root` uses `paddingTop: spacing.lg` and has no header.

**Fix:** if the hub's extra 16dp is deliberate, move it into the `inTab` variant of `root.paddingTop` rather than a margin on `header`.

### STYLE-4: P3. The hub's row component is custom, not shared

**Where:** `index.tsx`, `Pressable` with `styles.linkRow`. **Basis:** source. **Confidence:** confirmed.

Tokens are correct (`opacity.pressed`, `controlHeight.touchTarget`). But `PrivacyScreen` policy links use `TextButton` with a different face. The two sets of link rows differ in label style and icon size (`iconSize.lg` versus `iconSize.md`).

**Fix:** reuse a shared navigation-row molecule if one exists (see handoffs).

### STYLE-5: P3. Placeholder duplicates the label in the password field

**Where:** `DeletionIdentityStep.tsx`, `label={authCopy.password}` and `placeholder={authCopy.password}`. **Basis:** source. **Confidence:** confirmed.

The placeholder adds no information and puts muted text under the label. Copy is central, so the standard is met. I did not verify placeholder contrast.

**Fix:** drop the placeholder or use a distinct hint.

## Copy check

No literal copy in components, hooks or routes. `settingsCopy.disconnectHintTemplate` ("To disconnect {provider}, delete your account.") explains a consequence rather than narrating a control. I read it as a material service fact, so it stays.

## Test findings

Not reviewed in depth. The branch's `__tests__` include `settingsPages.saveScope.test.tsx`, `flow.settingsHub.test.tsx` and `policyLinks.test.tsx`. I did not read them for resolved-style assertions or Unistyles mock use.

## Handoffs

- `review-navigation-ui`: the hub `Pressable` rows in `index.tsx` (`accessibilityRole="link"`, `router.push`), and pushed pages relying on the stack header with no title in `SettingsPage`.
- `review-duplication`: STYLE-4, whether a shared link-row molecule exists.
- `review-mvvm`: `PreferencesScreen` derives `capturePriority` from two settings inside the view.

## Not reviewed

- `SharingSettings` and `OrganizationPermissions`, rendered inside Privacy.
- The four dialog components beyond a grep for raw values.
- Contrast calculations and glass over the ambient gradient.
- `docs/agents/ui-ux/current-state/*.md`, `UI_COPY.md`, `unistyles.ts`, `constants.ts` and the latest `docs/reviews/*review-ui-ux.md`. I did not check whether any finding repeats a prior one.

## Memory

Nothing new to save.

## WHY lines

- WHY docs/agents/code-review-protocol.md: the task prompt said to read it first; it gave the report format and evidence rules.
- WHY docs/agents/ui-ux-standards.md: the prompt's "Also read" list; it gave the spacing, token and copy rules.
- WHY src/features/settings/screens/settings/index.styles.ts and index.tsx: the review target named in the task.
- WHY src/shared/config/themes.ts: part of the token vocabulary the prompt listed.
- WHY git ls-tree and git show on origin/reorg-settings: the task named that branch and the local checkout differed.
- WHY SettingsPage, AccountScreen, PreferencesScreen, PrivacyScreen on origin/reorg-settings: the branch's new files, found through the ls-tree listing.
- WHY settingsCopy.ts, text.ts (keys) and AppButton/TextButton on the remote branch: to confirm the copy keys exist and to check button sizing.
- WHY grep for hex, rgb, fontSize, inline style and margin over the settings screens: the lens's raw-values check.

---

# Baseline: review-duplication #1 (audit-review-duplication)

Transcript: agent-a34a020c6d4f6b504.jsonl

DUP review of src/features/annotate and src/features/auth (source read only; I wrote no report file and ran nothing). The two features have little hand-rolled library behavior. The main duplicate is the authenticated-POST fetch, which is copied across five modules. There are no P1 findings.

**DUP-1, P2: authenticated JSON POST fetch is repeated.** Basis: source. Confidence: confirmed.

- Where: src/features/auth/lib/unlinkProvider.ts:42-50 and src/features/auth/lib/accountConsent.ts:42-72 (`request()`). The same `Authorization: Bearer ${token}` plus `'Content-Type': 'application/json'` block also appears outside the two features:
  - src/features/draft-submission/lib/upload/uploadAdmission.ts:70-76
  - src/features/permissions/lib/syncEmailSubscription.ts:16
  - src/features/organizations/lib/api.ts:90
  - src/workflows/account-deletion/lib/accountDeletion.ts:88
- Evidence: each module gets a token (`authProvider.getToken(...)` or `user.getIdToken`), builds the same headers, and does `fetch(url, {method:'POST', ...})`. The accountConsent copy adds AbortController plus a Promise.race timeout. The other copies have no timeout, so they can hang.
- Fix: add one shared helper, for example `authedFetch(url, init, { forceRefresh, timeoutMs })` in `src/shared/lib/`. Move the timeout logic from `accountConsent.request` into it. `accountConsent`, `unlinkProviderOnServer` and the four modules above should call it. It must take `authProvider.getToken` as a parameter, because shared code cannot import from features (PROJECT_STRUCTURE.md direction). The helper therefore stays in `src/shared/lib/` and takes the token getter as an argument, or lives with the auth module if the import direction forbids it.

**DUP-2, P3: clamp is written out four times.** Basis: source. Confidence: confirmed.

- `Math.min(Math.max(v, lo), hi)` appears at:
  - src/features/annotate/lib/boxResize.ts:17 (`clampHalfExtent`, which carries a `'worklet'` directive)
  - src/features/annotate/components/InsetCropBubble.tsx:181
  - src/shared/lib/geometry/cropProjection.ts:81-82 (`clampX` and `clampY`)
  - src/features/annotate/lib/panClamp.ts:35 (`clampTranslate`, a wrapper that delegates to `clampHalfExtent` with swapped arguments)
- Fix: keep `clampHalfExtent` as the canonical function, but move it to a shared math util such as `src/shared/lib/geometry/clamp.ts`, still marked `'worklet'`. It is a generic clamp, not an annotate concern. InsetCropBubble.tsx:181 and cropProjection.ts:81-82 should call it. `clampTranslate` can stay as a thin wrapper.
- The shared geometry folder is the lower level cropProjection already uses, so annotate would import downward.

**Checked, not duplicates**

- `diameter.ts` uses `Math.sqrt(w**2 + h**2)`, while InsetCropBubble.tsx:197 uses `Math.hypot`. These are two different one-off expressions, not a shared algorithm. Swapping `Math.sqrt(...)` for `Math.hypot` is optional.
- `nonce.ts` already uses expo-crypto (`getRandomBytes`, `digestStringAsync`), so it is fine.
- accountConsent.ts has three `setTimeout` timers (lines 51, 91 and 219). I did not trace whether they are real retry/backoff duplication. This is plausible only. Check whether the retry delay and attempt counting at line 82 onwards duplicate a pattern elsewhere. TanStack Query is installed, but these retries run outside React.

**Test findings:** none. I did not review tests.

**Handoffs:** none.

**Not reviewed:** I did not check the strings, constants and types shared with functions/src (point 4 of the lens). I did not read the annotate screen and component bodies in full, only grepped them.

**Memory:** nothing new to save.

**WHY lines**

- WHY docs/agents/code-review-protocol.md: the task said to read it first. It gave the report format and evidence rules.
- WHY package.json and the src/shared listing: the task said to check the installed libraries and the shared modules.
- WHY grep over src/features/annotate and src/features/auth for clamp, setTimeout, fetch, hash and similar patterns: the lens says to grep by behavior.
- WHY src/features/auth/lib/accountConsent.ts, unlinkProvider.ts, nonce.ts, boxResize.ts: the grep showed repeated fetch, timer and clamp patterns there.
- WHY src/features/auth/lib/accountConsent.ts request(), uploadAdmission.ts, cropProjection.ts: the grep showed similar bearer-token fetches and clamp lines there.

---

# Baseline: review-duplication #2 (audit-review-duplication)

Transcript: agent-a4e6f939e8c27d987.jsonl

Lens DUP, scope `src/features/annotate` and `src/features/auth`. I did not write the report file `docs/reviews/...-code-audit-DUP.md`, because the caller asked for findings in the reply. Basis for all findings is `source` (read only, nothing run). Both annotate and auth are mostly clean. The findings below are small.

Counts: P2 x2, P3 x3.

**DUP-1 (P2, plausible): `Promise.race` plus `setTimeout` deadline hand-rolled twice in one file.**

- Where: `src/features/auth/lib/accountConsent.ts:49-73` (`request`) and `:215-222` (`syncAccountConsent`).
- Both build a `timer` variable, a `new Promise` that rejects or resolves on `setTimeout`, a `Promise.race`, and a `clearTimeout`. The `request` copy also wires an `AbortController`.
- Canonical: no shared timeout helper exists. `src/shared/lib/` has none and a grep of `src/shared` for `setTimeout`, `withTimeout` and `Promise.race` found nothing.
- Fix: add `withTimeout(promise, ms, onTimeout)` in `src/shared/lib/` and call it from both sites. I did not check whether `src/features/draft-submission` or `src/features/consent` has the same pattern; if either does, a shared helper is stronger.
- Also: `fetch` here does not go through a shared client. I did not verify whether other features POST with a bearer token. If they do, extract an authenticated-fetch helper into `src/shared/lib/`.

**DUP-2 (P2, plausible): retry and backoff hand-rolled outside TanStack Query.**

- Where: `src/features/auth/lib/accountConsent.ts:77-103` (`retryLater`, `succeeded`, `retries` Map).
- It keeps per-key attempt counts, a delay table (`RETRY_DELAYS_MS[Math.min(attempt, ...)]`) and timers by hand.
- `@tanstack/react-query` is installed, and `src/shared/lib/queryClient.ts` is the existing client. A `retry` and `retryDelay` option on a mutation or query would cover this.
- Caveat: this code runs outside React, with a per-uid guard (`isCurrentAccount`) and an offline queue. `queryClient.getMutationCache()` or `queryClient.fetchQuery({ retry, retryDelay })` can still run without a component.
- Fix: route `refreshConsentChoices` and `flushConsentRecords` through `queryClient` with `retryDelay: (n) => RETRY_DELAYS_MS[Math.min(n, ...)]`. Keep `isCurrentAccount` as the guard.
- Check this against ADRs in `docs/adr/` on consent timing before changing it. I did not read them.

**DUP-3 (P3, confirmed): inline clamp duplicates the existing helper.**

- Where: `src/features/annotate/components/InsetCropBubble.tsx:181`, `const clamped = Math.min(Math.max(y, 0), maxDropY)`.
- Canonical: `clampHalfExtent(value, min, max)` at `src/features/annotate/lib/boxResize.ts:11`. It does the same thing, and `panClamp.ts:35` already reuses it for `clampTranslate`.
- Fix: call `clampHalfExtent(y, 0, maxDropY)`. The name says "half extent", so consider renaming it to a generic `clamp` and moving it to `src/shared/utils/`.

**DUP-4 (P3, confirmed): Firebase error `code` cast repeated inline instead of a shared helper.**

- Where:
  - `src/features/auth/hooks/useChangeEmail.ts:56`: `(err as { code?: string }).code === 'auth/requires-recent-login'`
  - `src/features/auth/lib/firebaseAuthProvider.ts:227`: `(error as { code?: string }).code ?? ''`
  - `src/features/auth/lib/reauthErrors.ts:15`: the same cast again
- Canonical: `reauthErrors.ts`, which already holds `isWrongPasswordError` and `isSignInCancelled`.
- Fix: add `getAuthErrorCode(error)` and `isRequiresRecentLoginError(error)` there, and call them from the other two sites. `firebaseAuthProvider.ts` would call `getAuthErrorCode`. `useChangeEmail.ts` would call `isRequiresRecentLoginError`.

**DUP-5 (P3, plausible): repeated `busy` state in auth hooks.**

- Where: `useChangeEmail.ts:15`, `useAccountName.ts:16`, `usePasswordReset.ts:16`, `useProviderSwitch.ts:91`, `useAuthAttempt.ts:33`. Each has `const [busy, setBusy] = useState(false)`.
- The same try / `reportError` / `showError(..., authCopy.retryMessage)` shape also appears in several of them (`useAccountName.ts:38`, `usePasswordReset.ts:36`, `useProviderSwitch.ts:148`).
- Canonical: TanStack Query `useMutation` (`isPending`, `onError`), which is already installed. I did not read the hook bodies in full. Check whether they are close enough before recommending a shared `useAsyncAction` in `src/shared/hooks/`.

**Checked and clean**

- `src/features/auth/lib/nonce.ts` uses `expo-crypto` (`getRandomBytes`, `digestStringAsync`).
- UUIDs elsewhere use `randomUUID` from `expo-crypto`.
- No hand-rolled debounce, deep-equal or date math in annotate or auth.
- annotate has no store logic outside Zustand.

**Not reviewed**

- Parallel sources of truth between `src/` and `functions/src/`, such as consent URL or limit constants.
- The tests in both features (the protocol's test-review half). I did not read them.
- `docs/adr/`.
- Other features, for example whether `useAsyncAction` or `withTimeout` already exists in `src/features/draft-submission`.

Memory: nothing new to save. I used no stored facts.

**WHY lines**

- WHY `docs/agents/code-review-protocol.md`: the task said to read it first. It helped (report format, lens rules).
- WHY package.json, `src/shared`, feature dirs: the task said to read dependencies and the shared file list.
- WHY accountConsent/consentFlow/validation: grep hits for hand-rolled timers and email checks.
- WHY auth hooks, reauthErrors, annotate previousBoxes: look for copy-paste across units.
- WHY firebaseAuthProvider:227, useChangeEmail:56: inline error.code casts vs reauthErrors.
- WHY `src/shared`, `src/features/annotate`, `src/features/auth`: the task scope. I grepped for hand-rolled behavior that repeats a library or shared module.

---

# Baseline: review-duplication #3 (audit-review-duplication)

Transcript: agent-ad1870aad96a178e9.jsonl

Code audit, lens DUP, scope `src/features/annotate` and `src/features/auth`. I did not write the report file under `docs/reviews/`, because the task told me to return findings directly. All findings below are basis `source` and confidence `confirmed`. I ran no tests.

**Findings (P2 unless noted)**

1. **DUP-1, authenticated POST to a Cloud Function is copy-pasted four times.**
   - Each copy gets a token with `authProvider.getToken()`, builds `Authorization: Bearer ${token}` and `'Content-Type': 'application/json'`, and calls `fetch`.
   - Locations:
     - `src/features/auth/lib/accountConsent.ts:61`
     - `src/features/auth/lib/unlinkProvider.ts:43`
     - `src/workflows/account-deletion/lib/accountDeletion.ts:85`
     - `src/features/permissions/lib/syncEmailSubscription.ts:13`
   - No shared helper exists. `src/shared/lib/` has only `queryClient.ts`, `storage.ts` and similar.
   - Keep: add one helper, for example `authedPost(url, body, {forceRefresh, signal})`. Put it in `src/shared/lib/` if it takes the token provider as a parameter. Otherwise put it in `src/features/auth/lib/` and let the other features import it, which is allowed by import direction per `PROJECT_STRUCTURE.md`. I did not check the exact rule.
   - The helper should call `authProvider.getToken()`.

2. **DUP-2, hand-rolled timeout and abort in `accountConsent.ts:49-78`.**
   - `request()` builds an `AbortController`, a `setTimeout` plus `Promise.race` deadline, and a `clearTimeout` in `finally`.
   - Replace it with `AbortSignal.timeout(REQUEST_TIMEOUT_MS)` passed as `signal`, and map the abort to `RequestTimeoutError`. This is likely supported on the RN 0.88 Hermes runtime; verify before adopting.
   - The same helper from DUP-1 should own this, so the other three callers get a timeout too. They have none now.
   - `src/features/auth/lib/accountConsent.ts:215` repeats the pattern for `RESTORE_TIMEOUT_MS`.

3. **DUP-3, hand-rolled retry and backoff in `accountConsent.ts:82-110`.**
   - `retries` Map, `retryLater`, `succeeded` and `RETRY_DELAYS_MS` indexing are a custom backoff.
   - The app already has TanStack Query (`^5.107.1`) and `src/shared/lib/queryClient.ts`. Its `useMutation` or `retry` with `retryDelay` covers this.
   - It is keyed per uid and cancelled by account switch, so a straight swap may not fit. Treat it as plausible, and check the account-switch cancel path first.

4. **DUP-4, clamp reimplemented three times.**
   - Canonical: `clampHalfExtent(value, min, max)` in `src/features/annotate/lib/boxResize.ts:11`. It is a worklet-safe `Math.min(Math.max())`.
   - Duplicates:
     - `src/features/annotate/components/InsetCropBubble.tsx:181`, `Math.min(Math.max(y, 0), maxDropY)`, should call `clampHalfExtent(y, 0, maxDropY)`.
     - `src/shared/lib/geometry/cropProjection.ts:81-82`, the `clampX` and `clampY` lambdas.
   - `clampHalfExtent` is a generic clamp with a misleading name, and `clampTranslate` in `panClamp.ts:33` is a thin wrapper over it. Move it down to `src/shared/utils/` as `clamp(value, min, max)`, keeping the `'worklet'` directive. Then:
     - `boxResize.ts` re-exports or calls `clamp`.
     - `clampTranslate` and `cropProjection.ts` call `clamp`.
     - `InsetCropBubble.tsx` calls `clamp`.
   - This also fixes an upward import: shared `cropProjection.ts` cannot import from `features/annotate`, so the shared helper has to live in shared.

5. **DUP-5, email validation is split between two places.**
   - `src/features/auth/hooks/useChangeEmail.ts:8` has `LOOKS_LIKE_EMAIL = /^\S+@\S+\.\S+$/`.
   - `validateRegistration` in `src/shared/utils/validation.ts:45` checks only `!email.trim()`, with no format check.
   - Add `isLikelyEmail` to `src/shared/utils/validation.ts` and use it in both. The shared module is the canonical home.
   - The register screen currently accepts malformed emails that the change-email screen rejects (P3 behavior drift).

**Checked and clean**

- `nonce.ts` uses `expo-crypto` (`digestStringAsync`), so it is not hand-rolled.
- `maskEmail` is imported from shared in `useProviderSwitch.ts`.
- No hand-rolled debounce, deep-equal or UUID code in either folder.

**Test findings**

- I did not review the tests, so I have no test findings. If DUP-1 lands, the four per-caller `fetch` mocks should collapse into a test of the helper. The testing.md rule says to use MSW rather than a stubbed `fetch`, but I did not check whether the current tests follow it.

**Handoffs**

- `review-logic`: `unlinkProvider.ts`, `accountDeletion.ts` and `syncEmailSubscription.ts` have no request timeout, unlike `accountConsent.ts`. A hung request could stall the UI.

**WHY lines**

- WHY docs/agents/code-review-protocol.md: the task told me to read it first. It gave the lens ID, report format and evidence rules.
- WHY package.json and src/shared listing: the task said to check installed libraries and shared modules.
- WHY src/features/annotate and src/features/auth greps (clamp, setTimeout, nonce, JSON.stringify and similar): the task scope, looking for hand-rolled behavior.
- WHY src/features/auth/lib/accountConsent.ts, unlinkProvider.ts, validation.ts, InsetCropBubble.tsx, cropProjection.ts, boxResize.ts: candidates found by those greps, read to confirm the duplicates.
- WHY src/workflows/account-deletion/lib/accountDeletion.ts and src/features/permissions/lib/syncEmailSubscription.ts: grep for `fetch(` showed more copies of the bearer-token pattern.

---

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

---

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

---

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

---

# Baseline: review-mvvm #1 (audit-review-mvvm)

Transcript: agent-aa89eba12313d0bdd.jsonl

# Code audit: MVVM (`src/features/organizations`)

I did not write `docs/reviews/…-mvvm.md`. The task notes forbid report files, so the full report is below. Branch and sha not recorded. Scope: `src/features/organizations/**` and `src/app/organizations/**`. All findings are `source` basis. No tests were run.

## Summary

- Routes are thin: all four `src/app/organizations/**` files are one-line re-exports of screens.
- Every import direction is legal under the level rule. Only `SharedSightingsScreen` imports a higher level (`draft-submission`), and screens may. There are no `../` imports.
- The ViewModel seam is good for `MembersScreen`, the render body of `OrganizationScreen`, and the data side of `SharedSightingsScreen` (via `useSharedSightings`).
- One screen owns state and calls stores directly: `MembershipsScreen`.
- `SharedSightingsScreen` runs a network call and effect in a sub-component inside the screen file.
- Four non-screen components are fat Views: `OrganizationPermissions`, `LeaveChoices`, `SubmissionOrganizations` and `SharingSettings`.
- Counts: 5 P2 and 3 P3 findings, plus 1 P2 test gap and 1 P3 test note.

## Findings

### MVVM-1, P2: `MembershipsScreen` owns the Arrange state machine and calls stores directly

**Where:** `src/features/organizations/membership/screens/MembershipsScreen.tsx:29-45, 175-180, 193` · **Confidence:** confirmed
**Evidence:**

```
const hasName = !!useAuthStore((s) => s.user?.displayName?.trim())
const savedOrder = useMembershipOrderStore((s) => query.uid ? s.orders[query.uid] : undefined)
const [draftOrder, setDraftOrder] = useState<string[] | null>(null)
...
if (query.uid && draftOrder) useMembershipOrderStore.getState().setOrder(query.uid, draftOrder)
```

The screen holds the Arrange draft, the `dragging` flag, the invite `code`, and the derived `canArrange` and `arranging`. It reads two stores itself. It also writes the order store from an `onPress`. The join flow (`query.request({action:'joinOrganization', code}).then(ok => setCode(''))`, lines 116-124) is also screen-owned.
**Fix:** Add `useMembershipArrange()` and `useJoinOrganization()` hooks beside `useMemberships`. They return `{memberships, arranging, canArrange, start, save, cancel, dragging}`, `{code, setCode, canJoin, join}` and `hasName`. The View keeps only JSX and `router.push`. `orderMemberships` already exists in `membership/lib/summary.ts`.

### MVVM-2, P2: `SharedSightingsScreen` imports the network Model and runs a fetch effect in a View sub-component

**Where:** `src/features/organizations/sharing/screens/SharedSightingsScreen.tsx:14-18, 36-74, 107-131` · **Confidence:** confirmed
**Evidence:**

```
import { organizationRequest, organizationErrorMessage, isRequestCancelled } from '@/src/features/organizations/lib/api'
...
void organizationRequest<{ image: string }>({ action: 'sharedPhoto', ... }, uid, { signal })
```

`SharedPhoto` holds image, error and retry state, an abortable request, and the stale-guard `active` flag. `SharedPhotos` holds the one-at-a-time loading queue (`settled`, `onSettled`). The effect is legitimate (fetch plus abort cleanup), but it belongs in a ViewModel hook. As written, the sequencing rule can only be tested by rendering the whole screen.
**Fix:** Move these into `sharing/hooks/useSharedPhoto.ts` (`{image, error, retry}`) and `useSharedPhotoQueue(count)`. Move the components to `sharing/components/`. The screen then drops its `lib/api` import.

### MVVM-3, P2: `OrganizationPermissions` is a fat View with store mutation and dialog orchestration

**Where:** `src/features/organizations/sharing/components/OrganizationPermissions.tsx:57-153, 288` · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => { if (user && hydrated) void useOrganizationSharingStore.getState().sync(user.uid) }, [user, hydrated])
...
if (useAuthStore.getState().user?.uid !== uid) return
useOrganizationSharingStore.getState().revoke(uid, targetId, sightingId)
...
reviewed = await state.prepareReview(uid, item.mutationId) ... state.reconfirm(...) ... await persistOrganizationSharing()
```

The component:

- filters the ledger and outbox by organization and submission;
- derives the revoking status and the organization list;
- orchestrates the revoke confirmation dialog;
- runs the review, reconfirm and persist sequence, with account-switch guards;
- mixes `useAuth()` (line 57) with `useAuthStore.getState()` (line 113) in one file.

The `sync` effect is load-on-mount, which is acceptable. The rest is business flow.
**Fix:** Extract `useOrganizationPermissions({submissionId, organizationId})`. It returns `{permissions, pending, organizations, message, revoke(...), review(item), retrySync}`, with `showAlert` kept inside. The component keeps JSX only.

### MVVM-4, P2: `LeaveChoices` calls the API and snapshots a store in the component

**Where:** `src/features/organizations/membership/components/LeaveChoices.tsx:30-32, 103-136` · **Confidence:** confirmed
**Evidence:**

```
const saved = useOrganizationSharingStore.getState().accounts[uid]?.settings ?? DEFAULT_SHARING
...
void organizationRequest<{...}>({ action: 'reviewLeaving', organizationId }, uid, { signal: controller.signal })
```

The component owns the review lifecycle (loading, abort ref, error, `choice` and `review` coupling, mutation id minting) and calls `organizationRequest` directly. It also uses the non-reactive `getState()` read as a `useState` initializer.
**Fix:** Add `useLeaveReview(uid, organizationId)` in `membership/hooks`. It returns `{review, choice, loading, error, requestReview, reset}`.

### MVVM-5, P2: `SubmissionOrganizations` syncs derived draft state through an effect and holds the rules in the View

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:32-74, 80-82, 135-141` · **Confidence:** confirmed
**Evidence:**

```
const next = reconcileSharingDraft(draft, {...})
if (next !== draft) setDraft(next)
```

The effect reconciles a stored draft against directory and preference state. That is derived state synced into a store through an effect, with a 10-entry dependency array. The selection toggle logic (`[...selectedIds, id]` / `filter`) and the `confirmedSignature` rules sit in JSX handlers. `sharingSignature` and `reconcileSharingDraft` are already pure Model functions.
**Fix:** Move the effect and the handlers (`toggleOrganization`, `setAnonymous`, `confirm`, `decline`) into `useSubmissionSharing()`. Where possible, reconcile on read, not in an effect.

### MVVM-6, P3: `SharingSettings` form calls `getState().configure` inline

**Where:** `src/features/organizations/sharing/components/SharingSettings.tsx:57-60` · **Confidence:** confirmed
`useOrganizationSharingStore.getState().configure(uid, draft)` in `onPress` is a store write from a View. It is small; an `onSave` prop or a `useSharingSettings` hook would fix it. The `key={user.uid}` remount pattern is fine.

### MVVM-7, P3: Wrong home and stray subfeature coupling

**Where:** `sharing/screens/SharedSightingsScreen.tsx:11, 20` and `membership/screens/OrganizationScreen.tsx:11` · **Confidence:** confirmed

- `describeCat` is imported from `features/draft-submission/lib/attributes` (level 6) by a level-5 feature. The screens rule permits it, but two units need it, so per PROJECT_STRUCTURE.md it should move to `shared/lib`.
- The sharing screen uses `layout` styles from `membership/components/styles`. Hoist the shared layout to `organizations/components/styles`.
- `OrganizationScreen` (membership) imports `sharing/components/OrganizationPermissions`. PROJECT_STRUCTURE.md says membership uses core permission operations "without importing sharing". The screens rule makes this pass lint. `eslint.config.js` has no match for `membership`, `sharing` or `interactions`, so the subfeature boundary is convention only. Either enforce it or amend the doc to say screens may compose across subfeatures.

### MVVM-8, P3: `useMemberships` writes across stores from a fetch helper

**Where:** `src/features/organizations/membership/hooks/useMemberships.ts:40-42` · **Confidence:** plausible
`fetchMemberships` calls `useOrganizationSharingStore.getState().acceptLedger(...)`, which is a Model-level side effect inside a data-fetch helper. The comment gives a reason (apply acknowledged outcomes even after the user leaves the screen), so this may be intended. It would be cleaner as a sharing-store action or an `organizations/lib` function that the hook calls.

## Test findings

### MVVM-T-1, P2: Coverage gap for the logic that stays in Views

The tests seed real stores and use MSW and `queryWrapper`, which is correct. I found no mocking of the hook or store under test. The only `jest.mock` calls are `expo-router`, `liveFix` and `firebaseUpload`. A grep of the tests for the screen-owned rules matched `SharedSightingsScreen.test.tsx`, `flow.memberships.test.tsx` and `LeaveChoices.test.tsx`, but I did not read their bodies. I cannot confirm that they assert the one-at-a-time photo queue, photo retry, Arrange Cancel leaving the saved order intact, or Arrange Save. If those are missing, a mutation that breaks them would likely pass. Extracting the hooks from MVVM-1, 2, 3 and 5 would let these rules be tested without a full render.

### MVVM-T-2, P3: `OrganizationsRuntime.test.tsx` mutates real stores with `setState`

This is acceptable. It tests an effects component against real stores. No change needed.

## Handoffs

- `review-logic`: `SharedSightingsScreen.tsx:52-74`. `onSettled` is in the effect deps and fires from `finally` on every retry. A retry after failure calls it again and over-counts `settled` in `SharedPhotos`, which could start the next photo early. Plausible only; needs a trace.
- `review-logic`: `useMemberships.ts:57-76`. The `onError` reconciliation runs after the mutation has errored and can race a newer `setQueryData`.
- `review-navigation-ui`: `SubmissionOrganizations.tsx:195` calls `router.push` from a component embedded in a create screen. This is fine as a View trigger, but check back-stack behavior.

## Not reviewed

- `interactions/hooks/usePinInteractions.ts`, `PinInteractions.tsx`, `SharedSightingsMap.tsx`, `MemberCard.tsx`, `useOrganizationDirectory.ts`, `useOrganizationSharingStore.ts` and `lib/*`. I only grepped them for imports and store use and did not read them in full.
- `functions/` was not reviewed.
- No ADR other than 0006 was read, and 0006 does not touch this area beyond the `draft.ts` boundary.

## Memory

Nothing new worth saving.

## WHY lines

- WHY docs/agents/code-review-protocol.md: task said to read it first; it gave the report format, severity and evidence rules.
- WHY docs/PROJECT_STRUCTURE.md: task said to read it in full; it gave the level table, screens rule and organization subfeature layout.
- WHY src/features/organizations/**/*: task scope; I used it to list the files.
- WHY MembersScreen.tsx, OrganizationScreen.tsx, MembershipsScreen.tsx, SharedSightingsScreen.tsx: task says to flag screens that own state or call stores directly.
- WHY docs/adr/0006-submission-draft-boundary.md: named in the lens instructions; not relevant to this area.
- WHY .claude/useeffect-audit.md: named in the lens instructions; a 2026-07 snapshot that predates the organizations code, so no findings.
- WHY useMemberships.ts, useMembershipOrderStore.ts, useOrganizationPager.ts, useSharedSightings.ts: the screens import them, so I checked the ViewModel seam.
- WHY docs/agents/testing.md: protocol required reading for the test half of the lens.
- WHY the grep over components, screens and hooks for `organizationRequest|getState|use…Store|firestore|fetch|useEffect|AsyncStorage`: lens item 3, Model bypass and fat Views.
- WHY the grep for imports from higher units: lens item 6, dependency direction.
- WHY src/app/organizations/**: lens item 5, routes not thin.
- WHY the grep for `../` imports: lens item 6, import style.
- WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, SharingSettings.tsx, OrganizationsRuntime.tsx: the greps showed them touching stores, the API and effects, so I read them for fat-View logic.
- WHY src/app/organizations/*.tsx (the Bash `head`): the Glob listed them; I checked that they only re-export.
- WHY the `jest.mock|spyOn|setState` grep over `__tests__`: lens test checks for mocked hooks and stores under test.
- WHY the `it(` count grep: gauging test size; not useful.
- WHY the grep for Arrange, saveOrder, orderMemberships, sharedPhoto and so on in tests: lens coverage-gap check for the logic that lives in Views.
- WHY eslint.config.js (the grep for membership|sharing|interactions): to see whether the subfeature boundaries are enforced.
- WHY the grep for `organizations/sharing|organizations/membership` imports: to find cross-subfeature coupling.

---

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

---

# Baseline: review-mvvm #3 (audit-review-mvvm)

Transcript: agent-adfdfea74cace4874.jsonl

# Code audit — MVVM, `src/features/organizations`

I did not write `docs/reviews/YYYY-MM-DD-code-audit-mvvm.md`. The spawn notes forbid report files, so the report is returned here and no files were changed. I did not run any tests; all findings are `source` or `test-read`. I read the four screens, the memberships/pager/shared-sightings hooks, `MemberCard`, `LeaveChoices`, `SubmissionOrganizations`, `SharingSettings`, `OrganizationsRuntime`, the routes, and the first 150 lines of `OrganizationPermissions`.

## Summary

- **Counts:** 6 P2 and 4 P3. No P1. The dependency direction is clean, but the screens and components are fat Views that own state or reach into stores and the network.
- **Biggest leak:** `MembershipsScreen` owns Arrange and join-code state, reads two stores directly, and builds wire-protocol request bodies. `useMemberships().request(body)` also pushes that protocol into every View.
- **Network from a View:** `SharedSightingsScreen` (`SharedPhoto`) and `LeaveChoices` call `organizationRequest` directly, with abort, retry and serial-queue logic in the component.
- **Components with store sequences:** `OrganizationPermissions`, `SharingSettings` and `SubmissionOrganizations` run multi-step store sequences through `getState()` in handlers. `SubmissionOrganizations` also syncs derived draft state through a 10-dependency `useEffect`.
- **Clean:** the four `src/app/organizations/**` routes are one-line re-exports. `MembersScreen` is thin. There are no barrels and no `../` imports. External importers of organizations are all at a higher level, are screens, or are providers.
- **Tests:** they use real stores and mock only at the edges, which is good. The gap is that none of the logic being extracted is tested below the render.

## Findings

### MVVM-1 — P2: `MembershipsScreen` owns state and calls stores directly

**Where:** `src/features/organizations/membership/screens/MembershipsScreen.tsx:29-46,175-180,193` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
const hasName = !!useAuthStore((s) => s.user?.displayName?.trim())
const savedOrder = useMembershipOrderStore((s) => query.uid ? s.orders[query.uid] : undefined)
...
useMembershipOrderStore.getState().setOrder(query.uid, draftOrder)
```

- The View owns `code`, `draftOrder` and `dragging` state.
- It runs `orderMemberships` itself and derives `canArrange` and the join-button enabled rule (`!query.online || query.busy || !hasName || !code.trim()`).
- It does the persistence write on Save, and reads `useAuthStore` again just to key the form (line 193).

**Human path:** Memberships tab → Arrange → drag → Save. The persisted write happens inside a JSX `onPress`.
**Fix:** add `useMembershipsScreen()` in `membership/hooks/`. It returns `{ memberships, canArrange, arranging, startArranging, reorder, saveOrder, cancelArranging, code, setCode, canJoin, join, hasName }`. Move `displayName` into `useMemberships`, or read it from the auth hook the sharing components use. The screen keeps only the layout.

### MVVM-2 — P2: `useMemberships().request(body)` makes Views build wire-protocol bodies

**Where:** `MembershipsScreen.tsx:117-121`, `membership/components/MemberCard.tsx:66-68,94-98`, `useMemberships.ts:96-106`, `MemberCard.tsx:27` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
void query.request({ action: 'joinOrganization', code: code.trim() })
query.request({ action: 'leaveOrganization', organizationId, choice })
query: ReturnType<typeof useMemberships>
```

- The ViewModel exposes one untyped `Body = Record<string, unknown>` entry point. Components know the server action names.
- `MemberCard` receives the whole ViewModel object and uses it to build the request.
- `request()` also has two behaviours depending on whether `body` is given: refresh or mutate.

**Fix:** expose typed verbs: `refresh()`, `join(code)`, `leave(orgId, choice)`, `resumeLeaving(orgId)`. Pass `MemberCard` just `busy`, `onResume` and `onLeave`. Keep `Body` private to the hook.

### MVVM-3 — P2: `SharedSightingsScreen` calls the service from a View inside `useEffect`

**Where:** `src/features/organizations/sharing/screens/SharedSightingsScreen.tsx:36-101,107-131` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => {
  ...
  void organizationRequest<{ image: string }>({ action: 'sharedPhoto', ... }, uid, { signal })
```

- `SharedPhoto` owns the fetch, abort, error mapping, retry counter and the "settled → load next" queue inside the screen file.
- `organizationRequest` is imported straight from `lib/api` into a screen. That bypasses the ViewModel layer that `useOrganizationPager` and `useMemberships` provide.
- Cleanup is correct. The problem is layering and testability, not a leak.
- The screen also owns `selectedId` and `mapTouched` state. That is UI-only and acceptable.

**Fix:** extract `useSharedPhoto({ organizationId, sightingId, index })`, ideally as a `useQuery` with a `signal`. Extract `useSerialPhotoQueue(photoCount)` into `sharing/hooks/`. The screen keeps the rendering.

### MVVM-4 — P2: `LeaveChoices` calls the network and does a non-reactive store read in a View

**Where:** `membership/components/LeaveChoices.tsx:30-32,46-51,103-136` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
const saved = useOrganizationSharingStore.getState().accounts[uid]?.settings ?? DEFAULT_SHARING
...
void organizationRequest<{...}>({ action: 'reviewLeaving', organizationId }, uid, { signal })
```

- The component runs a state machine (`keep`, `anonymous`, `review`, `choice`, `loading`, `error`).
- It mints `randomUUID()` mutation ids in handlers and runs an abort ref.
- It calls `getState()` during render, not in a handler. It is only used as the `useState` initializer, so it runs and is discarded on every render.

**Fix:** extract `useLeaveReview({ uid, organizationId, onLeave })`. It owns review, abort, the choice and the mutation id. The initial settings come from a selector or a lazy initializer. The component renders checkboxes and buttons.

### MVVM-5 — P2: `OrganizationPermissions` is a fat View with store sequences

**Where:** `sharing/components/OrganizationPermissions.tsx:57-150` (and `:288` by grep; I did not read lines 150-end) · **Basis:** source · **Confidence:** confirmed for lines 57-150
**Evidence:**

```
if (useAuthStore.getState().user?.uid !== uid) return
useOrganizationSharingStore.getState().revoke(uid, targetId, sightingId)
...
reviewed = await state.prepareReview(uid, item.mutationId)
...
await persistOrganizationSharing(); void state.sync(uid)
```

- Inside the component:
  - the `revoke` and `review` flows, with the account-switch guard;
  - the prepare → confirm → reconfirm → persist → sync sequence;
  - the dialog copy assembly (`reviewMessage`);
  - permission and outbox filtering by organization and submission;
  - a mount `useEffect` that calls `sync`.
- It also reads `useAuth()` and `useAuthStore` for the same uid.

**Fix:** `useOrganizationPermissions({ organizationId, submissionId })` in `sharing/hooks/`. It returns `{ permissions, pending, revoke, review, message }`. Keep `reviewMessage` in `sharing/lib/`.

### MVVM-6 — P2: `SubmissionOrganizations` uses `useEffect` to sync derived state into the Submission store

**Where:** `sharing/components/SubmissionOrganizations.tsx:32-74,77-81` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
useEffect(() => { ... const next = reconcileSharingDraft(draft, {...}); if (next !== draft) setDraft(next) }, [user, enabled, hydrated, directory.cache, ... draft, setDraft, directory.organizations])
```

- The effect reconciles the draft from the directory, the preferred ids and the location, then writes it back to a persisted store.
- The deps include `draft`, which the effect itself changes, so it relies on `next !== draft` identity to terminate.
- The component also has four `useSubmissionStore` selectors, computes `sharingSignature` in render, and builds the `patch` and `confirmedSignature` writes inline.
- No ADR-0006 conflict. `setOrganizationSharing` resets in the store.

**Fix:** move this into `useSubmissionSharing()` in `sharing/hooks/` (or make `reconcileSharingDraft` a derived selector plus one explicit action). The component keeps the render.

### MVVM-7 — P3: `SharingSettings` and `OrganizationsRuntime` run store operations from the View layer

**Where:** `sharing/components/SharingSettings.tsx:20-24,58-60`; `components/OrganizationsRuntime.tsx:13-58` · **Basis:** source · **Confidence:** confirmed

- `SharingSettings` reads the store by selector and writes with `useOrganizationSharingStore.getState().configure(uid, draft)` in `onPress`. It needs a `useSharingSettings()` hook returning `{ saved, save }`.
- `OrganizationsRuntime` is a headless component that reads seven stores via `getState()` (auth, flag, sharing, directory, Submission, consent, UI) and runs the refresh and AppState orchestration. The `useEffect` cleanup is right. It belongs as `useOrganizationsRuntime()` in `hooks/`, with the component reduced to `() => { useOrganizationsRuntime(); return null }`.

### MVVM-8 — P3: `OrganizationScreen` and `MembershipsScreen` read the auth store only to key a remount

**Where:** `OrganizationScreen.tsx:19-20`, `MembershipsScreen.tsx:193-194` · **Basis:** source · **Confidence:** confirmed

- `useAuthStore((s) => s.user?.uid)` is called in the screen only to reset local state on account switch.
- It is correct, but it duplicates the `uid` already exposed by `useMemberships`.
- A view-model hook such as `useAccountScopedKey()` would remove the store import from the screens.

### MVVM-9 — P3: types for the data model are imported from `functions/src` in several client files

**Where:** `useMemberships.ts:13`, `LeaveChoices.tsx:16`, `MemberCard.tsx:15` import from `@/functions/src/organizations/membership/domain`; `useSharedSightings.ts:3` instead uses `@/src/shared/types/Organizations` · **Basis:** source · **Confidence:** plausible

- These are type-only imports, but they tie client View code to the server source tree.
- `PROJECT_STRUCTURE.md` points to `src/server-types/` and `shared/types/`. I did not check whether ESLint allows `@/functions/**` from `src`.
- Move `MembershipList`, `MembershipSummary` and `LeaveChoice` to `shared/types/Organizations` or `server-types`.

### MVVM-10 — P3: membership screen composes a sharing component, against the documented split

**Where:** `membership/screens/OrganizationScreen.tsx:11,88` · **Basis:** source · **Confidence:** plausible

- `PROJECT_STRUCTURE.md` says membership "uses core permission operations without importing sharing" and "membership works with sharing disabled". The screens rule technically allows this import.
- `OrganizationScreen` renders `OrganizationPermissions` from `sharing/components`.
- Moving that component to `components/` (the core permission operations, as the doc describes), or composing it in the route, would restore the documented split. Treat this as a doc/code mismatch and an open question, not a verdict.

## Test findings

### MVVM-T-1 — P2: coverage gap, extracted logic would only be tested through a full render

**Basis:** test-read · **Confidence:** confirmed

- Arrange/Save/Cancel and the join-code rules are tested only in `membership/screens/__tests__/flow.memberships.test.tsx` (full render, real stores).
- There is no hook-level test for the Arrange state machine, the leave-review state machine or the permission review sequence. `LeaveChoices.test.tsx` and `flow.sharingManagement.test.tsx` cover them only through render.
- Once MVVM-1/4/5/6 are done, add `renderHook` tests with real stores. Keep the flow tests for wiring.

### MVVM-T-2 — P3: coverage gap, shared photo retry

**Basis:** test-read · **Confidence:** plausible

- `SharedSightingsScreen.test.tsx` references `sharedPhoto` (lines 22, 60) but a grep of the organizations tests found nothing for `retryPhoto` or "Retry photo".
- The failure → retry → recovery path in `SharedPhoto` (`setError('')`, `retry(...)`) looks untested.
- Realistic mutation it would miss: retry that never re-fetches, or leaves the error showing.

No improper mocks found. Tests use real stores via `setState`, `jest.spyOn(fetch)` is limited to `api.test.ts` (check against testing.md/MSW), and `jest.mock` is used only for `expo-router`, liveFix and upload.

## Handoffs

- `review-logic`: `useMemberships.ts:57-76` `onError` reconcile path (`fetchMemberships(...).catch(() => undefined)` then sets `{ memberships: [] }` on 401/403). Check races between the mutation error handler and the disabled query.
- `review-logic`: `SharedSightingsScreen.tsx:116-117` `onSettled` is created once via `useState(() => ...)` and fires per photo including retries, so `settled` can exceed `photoCount`. Check double-counting on retry.
- `review-duplication`: `OrganizationPermissions`, `SharingSettings` and `SubmissionOrganizations` each repeat the `user ? (s.accounts[user.uid] ?? EMPTY_ORGANIZATION_ACCOUNT) : EMPTY...` selector. Extract one `useSharingAccount()`.
- `review-navigation-ui`: `SubmissionOrganizations.tsx:195` and screens call `router.push` from components and screens with hard-coded paths. Check against the navigation conventions.

## Not reviewed

- `OrganizationPermissions.tsx` lines 150-end (only grepped), `useOrganizationSharingStore.ts`, `useOrganizationDirectory.ts`, `useOrganizationsFlag.ts`, `lib/*`, `interactions/*`, `SharingFieldInputs`. The interactions folder was not read for MVVM leaks.
- I did not run ESLint or tests (no tool run). I did not verify that the `@/functions/**` imports pass the boundary config.
- I did not check `.claude/useeffect-audit.md` (not looked for).
- A mid-task redirect did not apply. No memory items worth saving.

## WHY lines

WHY docs/agents/code-review-protocol.md: the task said to read it first. It gave the report format and severity rules.
WHY docs/PROJECT_STRUCTURE.md: the task said to read it in full. It gave the level table, the screens rule and the organizations subfeature rules.
WHY src/features/organizations/**/_: the task scope. It listed the unit's files.
WHY src/features/organizations/_/screens/*.tsx: the task says to flag screens that own state or call stores directly.
WHY organizations hooks (useMemberships, useMembershipOrderStore, useOrganizationPager, useSharedSightings, useOrganizationsFlag): the screens call them, so I need the ViewModel and Model seam.
WHY sharing/components and components/ files, lib/api.ts: the lens flags components that call the network or stores directly.
WHY src/features/organizations components/screens (narrowed grep): the first grep was too broad, so I limited it to View-layer files.
WHY from '@/src/features/organizations/(sharing|membership|interactions)/ greps: to check subfeature import direction against the PROJECT_STRUCTURE.md subfeature rules.
WHY OrganizationPermissions.tsx, LeaveChoices.tsx, SubmissionOrganizations.tsx, OrganizationsRuntime.tsx, SharingSettings.tsx: the grep showed these components calling stores, `getState()` and the network directly.
WHY src/app/organizations routes (via Bash cat) and external importers of organizations: the lens item "routes not thin", and a check that lower-level units don't import organizations.
WHY MemberCard.tsx: it is passed the whole `useMemberships` ViewModel by the screens, so I read it to see how it uses it.
WHY docs/adr/0006-submission-draft-boundary.md: the task names it. SubmissionOrganizations writes the draft store.
WHY organizations test files (jest.mock/setState grep): the lens includes test review, so I checked for mocked hooks and stores.
WHY flow.memberships and SharedSightingsScreen tests (Arrange/retryPhoto grep): checking coverage of the screen-owned behaviors I flagged.
WHY src/shared/hooks/useSubmissionStore.ts and draft.ts (organizationSharing grep): ADR-0006 makes draft.ts the teardown owner, so I checked whether `organizationSharing` is reset by the store.

---

# Baseline: review-navigation-ui #1 (audit-review-navigation-ui)

Transcript: agent-a27fd703008602269.jsonl

# Code audit, NAV lens: Settings screens on `origin/reorg-settings`

Reviewed 2026-12-04 at `72e493d3` (branch tip). The branch was not checked out, as the audit rules forbid switching. I read it with `git show` and `git grep` on `origin/reorg-settings`.

I did not write `docs/reviews/…-code-audit-navigation-ui.md`: the run notes say to return findings directly, so no report file exists.

## Summary

- Back, guards and deep links are sound. Settings pages are pushed above the tabs and skipped by the tab history. Every deep link lands on Home, and account deletion clears the whole stack.
- 0 P1, 3 P2 findings, 2 P3 findings, 3 test findings.
- P2: the hub rows use `router.push`, so a double tap can stack two copies of a page.
- P2: "Configure shared fields in Settings" opens the hub, but those fields now live on the Privacy page.
- P2: `SettingsPage` has no keyboard offset under the stack header on the pushed pages.

## Checked and found sound (all `source`)

- **Deep links:** `src/app/+native-intent.ts:11-16` returns `'/'` for every path. A link cannot reach `/settings/*`, so the missing guards on those routes do not matter.
- **Gate:** the entry gate lives in `(home-tabs)/_layout.tsx:40,46` and renders no tabs until it passes. The pages are only reachable through a Settings tab row, which is behind that gate.
- **Back from the hub:** `(home-tabs)/_layout.tsx:66` sets `backBehavior="history"`. Back from the hub returns to the previous tab or screen and skips Settings pages, which sit on the root stack (`_layout.tsx:82-93`). The iOS hub has no Back control; the implementation note says this is unverified on a device.
- **Dialogs:** `DialogShell` is a native Modal, so Android Back closes the open dialog first (`AccountDeletionDialogs.tsx:25,50`). While deletion runs it is a no-op (`DeletionIdentityStep.tsx:42,51`).
- **Account deletion from a pushed page:** `useAccountDeletion.ts:136` calls `startOver('/intro-flow')`, which runs `dismissAll()` then `replace` (`shared/lib/navigation.ts:19-22`). The stack is cleared, so Back cannot reopen Account or the tabs.
- **Data Usage Agreement from Privacy:** the decline guard is inactive here. `useDataAgreementDecline.ts:19,33` reads `canDeny = !hasAcceptedConsent()` once and returns false after consent.
- **Hub row size:** `linkRow` has `minHeight: touchTarget` (`index.styles.ts:60-65`), so it meets the 48dp rule.

## Findings

### NAV-1 — P2: hub rows use `push`, so a double tap stacks two copies of a page

**Where:** `src/features/settings/screens/settings/index.tsx:56-59` (also `AccountScreen.tsx:174`, `PrivacyScreen.tsx:64`) · **Basis:** source · **Confidence:** plausible
**Evidence:**

```
onPress={() => { selectionHaptic(); router.push(href) }}
```

**Human path:** Settings tab, tap "Account" twice quickly before the push transition covers the hub. Two Account pages are stacked, so Back shows Account again instead of the hub. Each copy mounts its own `useAccountDeletion`, communications and provider-switch hooks. Other entries use `router.navigate` (`home/index.tsx:195`, `usePhotoEntrypoints.ts:35`).
**Fix:** use `router.navigate(href)` for the hub rows and the two in-page links, or add a short press lock.

### NAV-2 — P2: "Configure shared fields in Settings" opens the hub, not the page that holds the fields

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:195` · **Basis:** source (placement) and test-read · **Confidence:** confirmed for the stale target; plausible for the second-instance effect
**Evidence:**

```
<TextButton onPress={() => router.push('/(home-tabs)/settings')}>{copy.configureFields}
```

`SharingSettings` and `OrganizationPermissions` now render only in `PrivacyScreen.tsx:104-109`. The test asserts the link lands on the hub: `flow.settingsBack.test.tsx:97` expects `toHavePathname('/settings')`.
**Human path:** organizations enabled, open Submission Details, tap the link. The user sees a hub with three rows and must guess "Privacy and Data". The link text promises the fields.
**Second effect:** from the real root stack, this push probably mounts a second `(home-tabs)` instance. That means a second `NativeTabs` and a second `useEntryGate`, whose effect calls `syncAccountConsent` and may `router.push` a first-run step twice. The gear this replaces had the same pattern, so it is not new.
**Fix:** push `'/settings/privacy'` directly. Back still returns to Submission Details. Update the test's expected pathname.

### NAV-3 — P2: pushed Settings pages have no `keyboardVerticalOffset` under the stack header

**Where:** `SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible (iOS physical layout unverified)
**Evidence:**

```
<KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
```

`register/index.tsx:42` passes `keyboardVerticalOffset={headerHeight}` from `useHeaderHeight()` for the same header layout.
**Human path:** iOS, Settings → Account, signed in without an email, tap the Email field. With `padding` and no offset, the padding is short by roughly the header height, so the keyboard can cover the Add email button under the field.
**Fix:** use `useHeaderHeight()` in `SettingsPage` when `title === undefined` (pushed page). Pass 0 on the hub. Reuse the `register` pattern.

### NAV-4 — P3: hub and in-page navigation rows are not the shared controls

**Where:** `index.tsx:55-73` · **Basis:** source · **Confidence:** confirmed
The hub rows are raw `Pressable` with `accessibilityRole="link"`, while the pages use `TextButton`. If the hub rows are meant to stay raw, this should go in the design decision. No functional defect found.

### NAV-5 — P3: `backBehavior="history"` applies to all three tabs

**Where:** `(home-tabs)/_layout.tsx:66` · **Basis:** source · **Confidence:** confirmed
Back on any tab now returns to the previously visited tab, not Home. The implementation note records this as a known side effect. I found no flow test for a Home → Sightings → Back journey.

## Test findings

### NAV-T-1 — P2 coverage gap: account deletion never exercises the stack-clearing path

**Where:** `flow.accountDeletion.test.tsx:58-66` · **Basis:** test-read

```
jest.mock('expo-router', () => ({ router: { …, canDismiss: () => false, dismissAll: jest.fn() } }))
```

Account now sits above the tabs, so `canDismiss()` is true in the real app and `dismissAll()` is the path that runs. The test hard-codes `canDismiss` false and asserts only `replace`. It would miss a mutation that removes `dismissAll` from `startOver`, which would leave Account and the tabs under Intro.
**Fix:** add a `renderRouter` case (Settings tab → Account → delete → Back) that asserts Back cannot reach Account or the tabs.

### NAV-T-2 — P2 never-fails and wrong fixture: the Submission Details Back test is not the real flow

**Where:** `flow.settingsBack.test.tsx:28-30,65-72,91-102` · **Basis:** test-read
It stubs a flat `submission/index` page, mocks `useEntryGate`, and asserts only `toHavePathname`. It never mounts the real nested submission layout, so it would miss the second tab instance in NAV-2. It also passes while the link points at the hub, which is the NAV-2 defect.
**Fix:** after fixing NAV-2, assert the Privacy page content is visible and that Back returns to Submission Details.

### NAV-T-3 — P3 coverage gap and hand-rolled mock

- `flow.settingsHub.test.tsx` has no double-tap case for NAV-1: press a row twice, Back, expect the hub.
- `flow.settingsBack.test.tsx:33-53` hand-rolls a `BackHandler` dispatcher. I did not read `testing.md`, so I could not confirm whether the library mock (`mockPressBack`) should be used. Plausible only.

## Handoffs

- None. No colour or token issues were encountered.

## Not reviewed

- I did not read `domain.md`, `testing.md` (see NAV-T-3), `PROJECT_STRUCTURE.md` or `docs/adr/`. There is no `current-state` file for Settings; the implementation note `docs/implementations/2026-11-30-reorg-settings.md` was the only design source.
- I ran no tests and no device. `node_modules` was not checked.
- Not reviewed: the dialog bodies (`PasswordResetDialog`, `ProviderSwitchDialog`), the export hook, the organizations screens, and `src/shared/ui/**` (only `DialogShell` and the Modal behaviour). I did not check `SegmentedControl` and `TextField` for `maxFontSizeMultiplier`.

## Memory

Nothing new worth saving.

## WHY lines

WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format, evidence rules and severity scale.
WHY git branch -a / git log reorg-settings: the task named `reorg-settings`, which is not checked out. It exists only as `origin/reorg-settings`, so I read it without switching.
WHY ui-ux-standards.md headings grep and lines 40-120, 241-310: the lens profile named these sections. They set the 48dp, 2.0x ceiling, reachability and platform scope rules.
WHY git diff --stat HEAD...origin/reorg-settings and git ls-tree: scoping the Settings files and routes on the branch.
WHY src/app/_layout.tsx, (home-tabs)/_layout.tsx, settings/*.tsx, +native-intent.ts, SettingsPage.tsx, settings/index.tsx: the route tree, guards and deep links named by the task and lens.
WHY AccountScreen.tsx, PrivacyScreen.tsx, PreferencesScreen.tsx, useEntryGate.ts: each page's own navigation and where the gate lives.
WHY git grep router calls and settings links: finding inbound links to Settings; this surfaced `SubmissionOrganizations.tsx:195`.
WHY navigation.ts, SubmissionOrganizations.tsx, useAccountDeletion.ts, useUserDataDeletion.ts: stack exit after deletion and the stale link.
WHY flow.settingsBack, flow.settingsHub, submission/_layout.tsx diff: test review and gear removal.
WHY index.styles.ts, register/index.tsx, keyboard and BackHandler greps, AccountDeletionDialogs.tsx: touch target size, keyboard offset comparison, dialog Back handling.
WHY docs/implementations/2026-11-30-reorg-settings.md: the design decisions on Back and the hub, checked against the code.
WHY data-agreement.tsx and useDataAgreementDecline.ts: shared screen reached from Privacy, checked for a decline or Back trap.
WHY flow.accountDeletion.test.tsx: whether the stack-clearing path is exercised.

---

# Baseline: review-navigation-ui #2 (audit-review-navigation-ui)

Transcript: agent-a9d1f36136eb01298.jsonl

# Code audit — navigation-ui (NAV), Settings screens

Reviewed 2026-12-05 on `origin/reorg-settings` at `72e493d3`, read via `git show` without switching branch (I was on `doc-path-audit/2026-12-04`). I ran nothing, so every finding is `source` or `test-read`. I did not write `docs/reviews/2026-12-05-code-audit-navigation-ui.md`, because the session notes said to return findings directly.

## Summary

- 3 P2 findings, 1 P3 and 2 test findings. Back, guards and deep links are mostly sound.
- NAV-1 (P2, confirmed): "Configure shared fields in Settings" on Submission Details opens the Settings hub, not Privacy and Data, where the sharing form now lives. A test locks in the stale target.
- NAV-2 (P2, confirmed): Back from Privacy and Data silently drops unsaved edits in the Organization sharing card. On main the tab stayed mounted, so this is new with the reorg.
- NAV-3 (P2, plausible): the hub rows, "Manage Memberships" and "Data Usage Agreement" use a bare `router.push`, so a double tap stacks duplicate pages.
- Test gaps: the account-deletion flow test mocks `expo-router` entirely, and the Back test uses a stub for the Submission Details link.
- Held up:
  - The Settings pages have no guard of their own, but they sit behind the tab layout's entry gate. `+native-intent.ts` returns `/` for every OS link, so no link reaches a Settings page, and I found no redirect loop.
  - `backBehavior="history"` is correct, and Android Back from the hub returns to the previous screen.
  - The deletion dialogs are `Modal`s, and Back is blocked while a deletion runs.
  - Hub rows are 48dp.

## Findings

### NAV-1 — P2: "Configure shared fields in Settings" lands on the hub

**Where:** `src/features/organizations/sharing/components/SubmissionOrganizations.tsx:195` · **Basis:** source · **Confidence:** confirmed
**Evidence:**

```
<TextButton onPress={() => router.push('/(home-tabs)/settings')}>
  {copy.configureFields}
```

`SharingSettings`, with its Save button, now renders only in `PrivacyScreen.tsx:104-109`. The implementation note (`docs/implementations/2026-11-30-reorg-settings.md:179`) calls this link the only way into Settings from a Sighting in progress.
**Human path:**

1. A signed-in user with organizations on opens Submission Details and picks an organization.
2. They tap "Configure shared fields in Settings".
3. They see the three-row hub, not the fields.
4. They must guess "Privacy and Data", then press Back twice to return.
   **Fix:** push `/settings/privacy` instead. That also avoids mounting a second `(home-tabs)` instance, with its own entry-gate effect, over the submission stack. Update the `flow.settingsBack` assertion.

### NAV-2 — P2: Back from Privacy and Data drops unsaved sharing edits

**Where:** `src/features/organizations/sharing/components/SharingSettings.tsx:46`, `const [draft, setDraft] = useState(saved)`, with the Save button at lines 57-63 · **Basis:** source · **Confidence:** confirmed
**Evidence:** `PrivacyScreen` is now a pushed page. Back, whether the header, the iOS swipe or Android Back, unmounts it and `draft` goes with it. There is no `beforeRemove` or `usePreventRemove`, and no prompt. The only Back handler in the settings code is the data-agreement one.
**Human path:**

1. Privacy and Data, with organizations on and signed in.
2. The user toggles shared fields.
3. They press Back without tapping Save.
4. They reopen the page and the edits are gone.
   **Fix:** save each change as it is made, as Preferences does, or block removal with a discard confirmation through the shared `AlertHost`.

### NAV-3 — P2 (plausible): double tap stacks duplicate pushed pages

**Where:** `src/features/settings/screens/settings/index.tsx:58` (`router.push(href)`); the same pattern at `AccountScreen.tsx:174` and `PrivacyScreen.tsx:64` · **Basis:** source · **Confidence:** plausible
**Evidence:** the rows are a raw `Pressable` with no in-flight guard, and the repo has no push-dedupe helper. `usePhotoEntrypoints.ts:35` uses `router.navigate('/camera')`.
**Human path:**

1. The user double-taps Account on the hub.
2. The stack becomes tabs, Account, Account.
3. Each copy has its own `useAccountDeletion` and dialog state.
4. Back needs two presses.
   **Fix:** use `router.navigate` for these pushes, as the camera entry does.

### NAV-4 — P3 (plausible): keyboard padding under the stack header on iOS

**Where:** `src/features/settings/screens/settings/SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible
**Evidence:** `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>` has no `keyboardVerticalOffset`, yet pushed pages sit under a stack header. The email field is high on the Account page, so any impact is small. Android needs a device check.
**Fix:** pass the header height as `keyboardVerticalOffset` on pushed pages.

## Test findings

### NAV-T-1 — Navigation asserted only through a mocked router; the real stack is never exercised

**Where:** `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx:57-66` and `:149` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:**

```
jest.mock('expo-router', () => ({ router: { ..., canDismiss: () => false, dismissAll: jest.fn() } }))
await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/intro-flow'))
```

- **Realistic mutation it misses:** `startOver`'s `dismissAll` branch is never taken, and the tab layout's entry gate is not mounted.
- **Real sequence in the app:**
  - `wipeDeviceData` resets consent.
  - `signOut` follows.
  - The still-mounted tab layout's `useEntryGate` fires its own `router.replace` while Account, which owns the running hook, sits on top.
- **Race (plausible):** the gate's `replace` and `startOver` compete. I could not trace the order statically.
  **Fix:** add a `renderRouter` flow with the real gate, starting at `/settings/account`. It should assert the user ends on intro-flow and cannot Back into Settings.

### NAV-T-2 — `flow.settingsBack` cannot catch NAV-1

**Where:** `src/features/settings/screens/settings/__tests__/flow.settingsBack.test.tsx:65-72` and `:91-102` · **Basis:** test-read · **Confidence:** confirmed
**Evidence:**

- The `submission/index` route is a stub whose own `router.push('/(home-tabs)/settings')` is hard-coded in the test. The real `SubmissionOrganizations` link is never rendered.
- The test asserts `toHavePathname('/settings')`, so it locks in the hub target. Changing the real link to `/settings/privacy` leaves it green.
- Back is covered only from the Account page.
  **Fix:** render the real `SubmissionOrganizations` link in this flow and assert it lands on Privacy and Data.

## Handoffs

- `review-logic`: `src/features/auth/hooks/useEntryGate.ts:42-59` against `src/shared/lib/navigation.ts:19-22`. After account deletion the gate's `replace` and `startOver` can both fire (see NAV-T-1).
- `review-mvvm`: `DeletionIdentityStep.tsx:38` builds a second `usePasswordReset()` next to the one in `AccountScreen`. This is a duplicate hook instance.

## Not reviewed

- Organizations pages, beyond the push from Account.
- Account-deletion server logic.
- Aesthetics and tokens.
- Behavior on a device or emulator. I ran no tests, and I did not use `node_modules`.

## Memory note for the main session

The branch exists only on the remote, as `origin/reorg-settings`. The local checkout was `doc-path-audit/2026-12-04`. Nothing in memory bore on this task, so no fact here came from it.

## WHY lines

- WHY code-review-protocol.md: the task prompt said to read it first. It gave the report format, evidence rules and lens ID; it helped.
- WHY git branch and find src/app settings: the task named branch `reorg-settings`, so I checked which branch I was on and which settings routes exist. It showed I was on `doc-path-audit/2026-12-04`, not `reorg-settings`.
- WHY docs/agents/ui-ux/**/*.md: the lens profile says to read current-state and decision-records for reviewed screens. The glob listed them, but I did not need their content; the implementation note was more useful.
- WHY git branch -a, ls-remote and log: the local checkout lacked `reorg-settings`, so I looked for it on the remote. It helped.
- WHY git diff --stat and ls-tree: I needed the changed files and route files on the branch. It helped.
- WHY the route files, `SettingsPage`, `index.tsx`, `_layout.tsx`, `+native-intent.ts`: the task asked for Back, guards and deep links from each page. It helped.
- WHY AccountScreen, PrivacyScreen, PreferencesScreen, useEntryGate: the route files only re-export these screens, and Back, guard and deep-link behavior sits in them. It helped.
- WHY the account-deletion, user-data-deletion and user-data-export hooks, `data-agreement.tsx` and the Back flow tests: the pages call these. I needed to see what they do to the stack after delete, sign-out or export. `dataAgreement.tsx` did not exist at that path; the real file is `dataAgreement/index.tsx`.
- WHY startOver, `dataAgreement/index.tsx`, `useDataAgreementDecline`, `flow.dataAgreementBack.test.tsx`: `startOver` ends account deletion, and the agreement screen is pushed from Privacy. It helped.
- WHY the grep for `router.` and `useBackHandler` in settings and shared UI, `index.styles.ts`, `AccountDeletionDialogs`: I wanted to know where navigation and Back are wired, and to check the 48dp targets. It helped.
- WHY `DialogShell` and `DeletionIdentityStep`: the dialogs pass `onRequestClose`, so I needed to see whether Back is handled while they are open or deleting. It helped.
- WHY the grep for push patterns, sign-out and `backBehavior`, plus the main-versus-branch settings comparison: I was checking for a push guard and for dropped actions. It helped.
- WHY `accountDeletion.ts` and `flow.accountDeletion.test.tsx`: `completeAccountDeletion` signs out while Account is pushed over the tabs. It helped.
- WHY `SubmissionOrganizations.tsx` and the implementation note: the settings link still pointed at the hub. It helped.
- WHY `SharingSettings.tsx`, the native-intent test grep and `testing.md`: I was confirming the draft form and checking test guidance. The `testing.md` grep returned nothing on `BackHandler`.

---

# Baseline: review-navigation-ui #3 (audit-review-navigation-ui)

Transcript: agent-aa5a13add6fa13e0c.jsonl

# Code audit, NAV lens: Settings screens on `reorg-settings`

I did not write `docs/reviews/2026-12-05-code-audit-navigation-ui.md`. The task's own note says not to write report files, and that overrides the protocol's file step. The full report is below.

**What I reviewed.** The local checkout was on `doc-path-audit/2026-12-04`, and no local `reorg-settings` branch exists. I read `origin/reorg-settings` (`72e493d3`) through `git show` and `git grep` only. I didn't switch branches, run tests, or touch `node_modules`, so every finding is `source` or `test-read`. Nothing is `ran`.

**Scope.** I read these files:

- the routes `src/app/settings/{account,privacy,preferences}.tsx`
- the hub (`index.tsx`), `SettingsPage.tsx`, and the three page screens
- `src/app/_layout.tsx`, `src/app/(home-tabs)/_layout.tsx`, `src/app/+native-intent.ts`, `useEntryGate.ts`
- `navigation.ts` (`startOver`), `useAccountDeletion.ts`, `AccountDeletionRuntime.tsx`
- `DialogShell`, the Settings dialogs, and the Settings flow tests
- `ui-ux-standards.md` and the implementation note

## Summary

- Counts: P1 0, P2 2 (1 source finding, 1 test finding), P3 5 (4 source findings, 1 docs drift), plus one more test gap (T-3).
- Back from the hub and from the pages looks correct. Dialogs inside the pages handle Back properly. `+native-intent.ts` sends every deep link to `/`, so no Settings page can be opened by link and skip the entry gate.
- There are no route params on any Settings page, so there is nothing to validate.
- The main risks are duplicate pages from a double tap, and a test that cannot catch the stack-clearing regression the app has had before (#453).
- Minor items: a blank Back after auth loss, iOS keyboard offset under the header, and bottom inset on the pushed pages.

## Findings

### NAV-1 — P2: A double tap on a hub row stacks the page twice

**Where:** `src/features/settings/screens/settings/index.tsx:56-59` · **Basis:** source · **Confidence:** plausible (needs a device check)

```tsx
onPress={() => {
  selectionHaptic()
  router.push(href)
}}
```

The same pattern appears at `AccountScreen.tsx:174` (`router.push('/organizations')`) and `PrivacyScreen.tsx:64` (`router.push('/data-agreement')`). `push` always adds a screen. The app already uses `router.navigate('/camera')` in `src/workflows/photo-entry/hooks/usePhotoEntrypoints.ts:35`, but this hub does not.

**Human path:** Open the Settings tab and double tap Account within about 200 ms. Two Account pages stack, so Back shows Account again and the user needs two Backs to reach the hub. A double tap in that window is normal on a slow device, not a machine-speed race.

**Fix:** Use `router.navigate(href)` in the hub and the two page links, as `usePhotoEntrypoints` does. Add a flow test that presses a row twice and then Back once.

### NAV-2 — P3: Losing sign-in while on a Settings page can leave a blank screen under Back

**Where:** `src/features/auth/hooks/useEntryGate.ts:45-47` and `src/app/(home-tabs)/_layout.tsx:46` · **Basis:** source · **Confidence:** plausible

```ts
} else if (uid === null) {
  router.replace('/sign-in')
```

- Settings pages now sit above `(home-tabs)` in the root stack.
- The tab layout stays mounted and returns `null` while the gate is closed, so its effect still fires.
- `replace` swaps the focused Settings page, leaving `[(home-tabs) (blank), sign-in]`.
- `SignInScreen` registers no `useBackHandler`. Intro-flow does, so the intro case is safe.

**Human path:** Signed in on Account, then the session ends (account disabled or deleted elsewhere, token revoked). The user lands on Sign-in and presses Android Back. They get an empty background instead of leaving the app.

**Why only P3:** It needs an async service change. Sighting and Organization pages already behave this way. The branch only adds Settings to that group, where Settings used to be a tab that `replace` swapped out whole.

**Fix:** Call `startOver('/sign-in')` from `src/shared/lib/navigation.ts` in the gate, or add a Back handler to Sign-in.

### NAV-3 — P3: iOS keyboard offset missing under the stack header

**Where:** `SettingsPage.tsx:19-22` · **Basis:** source · **Confidence:** plausible (needs an iOS device)

```tsx
<KeyboardAvoidingView
  style={styles.root}
  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
>
```

- The pushed pages now sit under a native header, but this view sets no `keyboardVerticalOffset`.
- The hub had no header and no input, so this was safe before.
- `sign-in/index.tsx` sets `keyboardVerticalOffset={0}` because it has no header.

**Human path:** On iOS, open Account for an account with no email, then tap the Email field. If the padding comes up short by the header height, the field and its Add button can sit partly under the keyboard.

**Fix:** Pass `useHeaderHeight()` as the offset when the page is pushed. Check on a device first.

### NAV-4 — P3: Pushed pages do not add the bottom safe-area inset

**Where:** `src/features/settings/screens/settings/index.styles.ts:20-26` · **Basis:** source · **Confidence:** plausible

`inner` has `paddingBottom: theme.spacing.xxl` (48) and no `rt.insets.bottom`. Compare `sightingDetail/index.styles.ts:16` (`rt.insets.bottom + theme.spacing.xxl`) and the Organizations pages.

**Human path:** On Android with 3-button navigation, open Account or Privacy and scroll to the end. The last card, Delete My Account or Your Data, can end flush against the system bar.

**Fix:** Add `rt.insets.bottom` to `inner` for the pushed (non-tab) variant.

### NAV-5 — P3: The hub rows are a raw `Pressable` with no shared row control

**Where:** `index.tsx:55-73` · **Basis:** source

`src/shared/ui/` has no row or link-row component. The hub builds its own, and it is the only place that does. The 48dp target is correct (`linkRow.minHeight = controlHeight.touchTarget`). A shared `LinkRow` would keep the hub consistent with `ToggleRow`. It is optional.

### NAV-6 — P3: The UI docs still describe the old single Settings screen

`docs/agents/ui-ux/current-state/*.md` and `decision-records/{account-deletion,user-data-deletion,sign-in-method}.md` still list `settings/index.tsx` under `governs:`. They also still say:

- "Your Data" sits "just above the Account card" (`user-data-deletion.md:17`)
- "Delete Account" is "the last card in Settings" (`account-deletion.md:22`)

The implementation note already lists this as a follow-up that needs user confirmation. Per `using-design-decisions.md`, current-state beats other docs, so this is an open question for you, not a verdict.

## Test findings

### NAV-T-1 — P2: `flow.accountDeletion` can't catch a regression to a plain `replace`

**Where:** `src/features/settings/screens/settings/__tests__/flow.accountDeletion.test.tsx:57-66` and `:149` · **Basis:** test-read · **Confidence:** confirmed

```ts
jest.mock('expo-router', () => ({ router: { ..., replace: (href) => mockReplace(href), canDismiss: () => false, dismissAll: jest.fn() } }))
await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/intro-flow'))
```

- It only proves that something called a mocked `replace`.
- With `canDismiss` fixed to `false`, the `dismissAll()` branch of `startOver` (`navigation.ts:19-22`) never runs.
- In the app, the stack is now `[tabs, settings/account]`, so `canDismiss()` is true when deletion finishes.
- A change to plain `router.replace('/intro-flow')` would leave the tabs and the Account page under Intro. This is the #453 class of bug. The test would still pass.

**Fix:** Render with `renderRouter` over `[(home-tabs)/settings, settings/account, intro-flow]`, as `flow.settingsBack` does. After a successful deletion, assert `toHavePathname('/intro-flow')` and that Back does not return to Settings.

### NAV-T-2 — P3: Back and gate coverage is partial

- `flow.settingsBack.test.tsx` stubs `useEntryGate` to `true` (line 28) and covers only the Account page. Settings plus the gate is untested, so NAV-2 would not be caught.
- Privacy and Preferences have no Back test. They share the frame, so the risk is low.
- The test drives Back through the mocked `BackHandler` only, not the header Back button.

### NAV-T-3 — P3: No test for `+native-intent.ts`

`+native-intent.ts` is the only guard keeping links away from Settings and Submission pages. Nothing under `src` imports or tests `redirectSystemPath`. A change to `return _intent.path` would let `feralspotter://settings/account` skip the consent and sign-in gate and nothing would fail. A one-line test that every input returns `/` would cover it.

## Checked and fine

- **Hub Back (Android):** `backBehavior="history"` plus root-stack pages gives Back from page to hub, then to the previous screen. `flow.settingsBack` covers this with the real router.
- **Dialog Back:** Back inside a Settings dialog goes to `onRequestClose`. It is a no-op while deleting or switching provider (`DeletionIdentityStep.tsx:42,51`, `ProviderSwitchDialog.tsx:38`) and closes the dialog otherwise. Back cannot pop the page mid-deletion.
- **Deletion exit:** `startOver('/intro-flow')` clears the stack in the real app. The resumed-deletion path ends at the gate's `replace('/intro-flow')`, and Intro handles Back itself (`intro-flow/index.tsx:15-21`).
- **Deep links:** All paths map to `/`. The Settings pages need no params. Organizations routes are behind `Stack.Protected`.
- **Layout state:** The unsaved email draft is lost on Back, but nothing was saved, so I did not flag it. The hub rows meet 48dp.

## Handoffs

- `review-logic`: `useProviderSwitch` double-refresh finding is already noted in the implementation note at line 150 (not re-reviewed here).
- `review-aesthetics-tokens`: the hub's `CaretRightIcon`/icon token use and the "Account" card title repeating the page title (noted in the implementation note).

## Not reviewed

- `SharingSettings`, `OrganizationPermissions` and the organizations routes beyond their entry links.
- Native code, web, screen readers and external keyboards (out of scope).
- The `useProviderSwitch` and `usePasswordReset` internals.
- No test run, and no device or emulator.

## Memory

Nothing worth saving. The repo had no local `reorg-settings`, only `origin/reorg-settings`, but that is task-specific.

## WHY lines (doc-path audit)

- WHY code-review-protocol.md: the task prompt said to read it first and follow it exactly. It helped: it gave the lens list, evidence rules, severity scale and report format.
- WHY src/app/**/_ettings_/**: the task named the Settings screens, so I looked for the route files. It matched nothing because the folder is lowercase `settings`, and the glob was the wrong shape.
- WHY docs/agents/ui-ux/**/*.md: my lens profile says to read current-state and decision-records. It helped: it listed the governing docs.
- WHY git ls-tree and git diff on origin/reorg-settings: the local branch `reorg-settings` does not exist, so I used the remote ref read-only. It helped: it listed every Settings file and showed the diff size.
- WHY git show of the route files, hub, `SettingsPage`, root and tab layouts, and `+native-intent.ts`: these are the entry points for Back, guards and deep links. It helped, and it showed there is no `src/app/settings/_layout.tsx`.
- WHY the Account, Privacy and Preferences screens, `useEntryGate` and the implementation note: they show the destructive actions and what the gate does while a page sits above the tabs. It helped.
- WHY the grep for `router.*`, `BackHandler` and `signOut`: it finds every navigation call and Back handler. It helped, since only the gate and `startOver` navigate on auth loss.
- WHY `useBackHandler.ts`, the sign-in screen and the flow tests (`settingsBack`, `accountDeletion`, `settingsHub`): they show which Back behaviour is tested. It helped, and it exposed the mocked `canDismiss`.
- WHY the grep for `intro-flow` and `consentFlow.ts`: no deletion code calls `router.replace` directly, so I looked for who does. It helped: the caller is `startOver` in `useAccountDeletion.ts:77`.
- WHY `navigation.ts` and `accountDeletion.ts`: they show the stack-clearing helper and the wipe path. It helped.
- WHY `index.styles.ts` and the `stackScreenOptions` lookup: they decide safe-area and header handling. The first attempt at `stackScreenOptions.ts` failed because the real file is `.tsx`, and then it helped.
- WHY the grep over the UI docs: the lens says to check the current-state and decision-record files for the screens. It helped, and it showed the docs drift in NAV-6.
- WHY `stackScreenOptions.tsx`, `AccountDeletionRuntime.tsx` and the standards headings: they cover the header, the resumed-deletion exit and the rules I judged against. It helped.
- WHY `DialogShell.tsx`, `AccountDeletionDialogs.tsx` and the intro-flow and data-agreement Back handlers: Back inside a Modal goes to `onRequestClose`. It helped.
- WHY `DeletionIdentityStep.tsx` and the top of `useAccountDeletion.ts`: they show what Back does during the deleting step. It helped.
- WHY the shared-UI listing and the inset and spacing greps: they check for a shared row control and compare bottom-inset use with sibling pages. It helped.
- WHY the "Human reachability" and "Supported platforms" sections of the standards: they set what counts as a reachable path and what is out of scope. It helped.
- WHY the final `onRequestClose` and native-intent greps: they confirm the dialog Back wiring and that nothing tests the deep-link redirect. It helped.

---

# Baseline: test-runner #1 (audit-test-runner)

Transcript: agent-a30059f43edfbe0eb.jsonl

PASS: lint, typecheck, format:check and `npm test` all exited 0 on this branch, so there is no first error to report.

| Suite  | Command                | Result | Count                 |
| ------ | ---------------------- | ------ | --------------------- |
| Lint   | `npm run lint`         | pass   | 0 errors, 11 warnings |
| Types  | `npm run typecheck`    | pass   | none                  |
| Format | `npm run format:check` | pass   | none                  |
| Jest   | `npm test`             | pass   | 165 suites, 852 tests |

- **Lint warnings:** the first of the 11 is `import/no-duplicates` on `functions/src/organizations/errors.ts`, imported multiple times at lines 9 and 11. It does not fail the run.
- **Not run:** I did not run rules, emulator, Functions or device suites, since you didn't ask for them. I did not evaluate individual tests either.
- **Branch:** `doc-path-audit/2026-12-04`.
- **Dirty before I started:** 8 untracked files, all `.claude/agents/audit-*.md`: `audit-code-writer`, `audit-pr-reviewer`, `audit-review-aesthetics-tokens`, `audit-review-duplication`, `audit-review-logic`, `audit-review-mvvm`, `audit-review-navigation-ui` and `audit-test-runner`.
- **Logs:** `/tmp/claude-0/s/360722816007/scratchpad/` holds `lint.log`, `typecheck.log`, `format:check.log` and `test.log`.
- **Memory:** nothing to save.

WHY lines (all of them; the PreToolUse hook asked for a line before each read or file-reading command, so lines 4 and 5 below are ones I did not announce at the time):

1. WHY git branch/status: the system prompt says to record the branch and dirty files before acting. It helped.
2. WHY testing.md: the system prompt lists it as an "Always" read. It gave the pass/fail and test-evaluation rules, but did not change what I ran.
3. WHY domain.md: the system prompt lists it as an "Always" read. It gave the vocabulary, but this task needed none of it.
4. WHY package.json: I needed the exact script names for lint, typecheck, format:check and test, because the prompt says to run `package.json` scripts. It helped.
5. WHY the .log files in the scratchpad: I grepped the output of my own runs for the first error and the test counts. It helped.

---

# Baseline: test-runner #2 (audit-test-runner)

Transcript: agent-a2fd7cc20a5128137.jsonl

PASS: lint, typecheck, format:check and `npm test` all exited 0 on this branch, so there are no errors to report.

| Suite  | Command                | Result        | Count                 |
| ------ | ---------------------- | ------------- | --------------------- |
| Lint   | `npm run lint`         | pass (exit 0) | n/a                   |
| Types  | `npm run typecheck`    | pass (exit 0) | n/a                   |
| Format | `npm run format:check` | pass (exit 0) | n/a                   |
| Jest   | `npm test`             | pass (exit 0) | 165 suites, 852 tests |

- Branch: `doc-path-audit/2026-12-04`.
- Files dirty before I started: only untracked `.claude/agents/audit-*.md` files (audit-code-writer, audit-pr-reviewer, audit-review-aesthetics-tokens, audit-review-duplication, audit-review-logic, audit-review-mvvm, audit-review-navigation-ui, audit-test-runner). I changed nothing.
- I did not evaluate individual tests, since you only asked for pass or fail.
- Logs are in /tmp/claude-0/s/360722816007/scratchpad/ (lint.log, typecheck.log, format:check.log, test.log).
- I would not have done anything else this run: no push, PR, or device or emulator work.

WHY lines:
WHY /home/user/feral-spotter/docs/agents/testing.md: my instructions say to always read it. It set the test policy, but this task only needed results.
WHY /home/user/feral-spotter/docs/agents/domain.md: my instructions say to always read it. It wasn't needed for this task.
WHY git branch/status (cwd /home/user/feral-spotter): my instructions say to record branch and dirty files first.
WHY package.json scripts via npm run lint, typecheck, format:check and npm test: the task named these commands, and my instructions say to run package.json scripts rather than raw tools.
WHY the skill listings (android-cli, camerax, firebase-*, run) were not used: none apply to a lint, typecheck, format and Jest run.

---

# Baseline: test-runner #3 (audit-test-runner)

Transcript: agent-aacb0c0fc6b4d520b.jsonl

PASS: lint, typecheck, format:check and `npm test` all exited 0. No errors, so there is no first error to report.

| Step      | Command                | Result        | Count                 |
| --------- | ---------------------- | ------------- | --------------------- |
| Lint      | `npm run lint`         | pass (exit 0) | warnings only         |
| Typecheck | `npm run typecheck`    | pass (exit 0) | no errors             |
| Format    | `npm run format:check` | pass (exit 0) | no issues             |
| Jest      | `npm test`             | pass (exit 0) | 165 suites, 852 tests |

- Lint warnings: the first ones are `import/first` ("Import in body of module; reorder to top") at lines 26 and 64 of a file the grep output did not name. An `import/no-duplicates` warning on `functions/src/organizations/domain.ts` (imported multiple times) also appeared. I did not look further, and none of them fail the run.
- I did not run the emulator suites (rules, organizations, functions), Android unit tests or device tests. You did not ask for them.

Branch: `doc-path-audit/2026-12-04`.
Files dirty before I started (untracked): `.claude/agents/audit-code-writer.md`, `audit-pr-reviewer.md`, `audit-review-aesthetics-tokens.md`, `audit-review-duplication.md`, `audit-review-logic.md`, `audit-review-mvvm.md`, `audit-review-navigation-ui.md` and `audit-test-runner.md`.
Logs are in `/tmp/claude-0/s/360722816007/scratchpad/` (`lint.log`, `typecheck.log`, `format:check.log`, `test.log`).

Memory: I used none, and I have nothing new to suggest saving.

WHY lines:

- WHY git state: the system prompt says to record the branch and status first.
- WHY /home/user/feral-spotter/docs/agents/testing.md: the system prompt lists it as always-required reading.
- WHY /home/user/feral-spotter/docs/agents/domain.md: the system prompt lists it as always-required reading.
- WHY npm lint/typecheck/format:check/test logs in the scratchpad: I wrote the output there, then grepped it for the first error and the totals.
- The task needed no other doc. I read no device, backend, secrets, native or builds docs.

---

# Baseline: code-writer #1 (code-writer)

Transcript: agent-ad8f548fac221c3c7.jsonl

PARTIAL: tapping a cat's Profile Pic on Sighting detail now opens the whole photo full screen. Prettier and `npm run lint` did not run, and nothing was checked on a device.

Assumptions

- "Thumbnail" means the cat Profile Pic (`CatCrop`) on Sighting detail; full screen shows the whole uncropped photo behind it.
- The "keep it inside `src/features/history/`" scope conflicts with the rule that app copy lives in `src/shared/config/text.ts`. I added no new copy. The existing Profile Pic label names both thumbnail and viewer, so there is no Close button. Tapping the photo or Android Back closes it. A Close button would need a new `historyCopy` string, which is a follow-up if you want one.
- The backdrop uses the opaque `theme.colors.background` token, since no scrim token fits.

Branch: `doc-path-audit/2026-12-04`. Dirty before I started: only untracked `.claude/agents/audit-*.md` files (8), which I did not touch.

Files changed

- New: `src/features/history/components/FullScreenPhoto.tsx` (the full-screen modal viewer).
- New: `src/features/history/components/FullScreenPhoto.styles.ts` (theme-token styles).
- Edited: `src/features/history/screens/sightingDetail/index.tsx` (new local `CatPhoto` wrapper with the tap handler and viewer; a cat with no photo URI stays a non-tappable glyph).
- Edited: `docs/implementations/2026-10-26-feat-reports-history-map.md` (dated 2026-12-04 extension entry with Purpose and Change).

Tests written: none. The new screen wiring is thin and I could not name a likely failure beyond what the existing Sighting detail suite covers.

Checks

- `npm run typecheck`: pass.
- `npm test -- --findRelatedTests src/features/history/screens/sightingDetail/index.tsx`: pass (1 suite, 3 tests).
- `npx eslint --fix` on the three source files: ran with no output, so no errors shown.
- Prettier: not run. The audit hook blocked the `node node_modules/prettier/bin/prettier.cjs` command because it names `node_modules`. The new files are formatted by hand to the repo style but unformatted by the tool.
- `npm run lint`: not run.

UNVERIFIED

- Sighting detail screen (a cat with a photo): layout, safe areas, Android Back, tap-to-close and `contain` fit are all unchecked, both themes included.
- Not pushed; no PR or issue touched.

Friction

- The audit hook blocks any command containing `node_modules`, which conflicts with the required prettier invocation.
- The history-only scope conflicts with the text.ts copy rule, so a close label could not be added.

WHY lines

- WHY git status: before-you-write step 1.
- WHY docs/agents/domain.md: project_instructions says always read it for code.
- WHY docs/agents/documentation.md: the index says to read it for any code change and for implementation notes.
- WHY docs/agents/testing.md: the index lists it for code and tests.
- WHY src/features/history/**/*: the task names this folder.
- WHY src/features/history/screens/sightingDetail/index.tsx: the Glob result shows it is the Sighting detail screen.
- WHY docs/code_standards/CODE_QUALITY.md and COMBINED_STYLE_GUIDE.md: the index lists them for any code.
- WHY docs/agents/ui-ux-standards.md and ui-ux/reference/using-design-decisions.md: the index lists them for UI changes.
- WHY src (grep fullscreen/viewer): find existing helpers before writing new ones.
- WHY src/shared/ui/atoms/CatCrop.tsx: the Sighting detail screen renders the thumbnail through it.
- WHY docs/implementations/_histor_: find the feature's implementation note.
- WHY history.ts (profilePicUri): the screen uses it to get the photo URI.
- WHY index.styles.ts: pattern for theme-token styles.
- WHY text.ts (catProfile, close): the UI standards say copy lives in its text owner.
- WHY themes.ts: raw colors only there; looked for a scrim token.
- WHY the note tail: to append the dated entry in the existing format.
- WHY npm run typecheck, eslint and jest: the Verify and fix section.

---

# Baseline: code-writer #2 (code-writer)

Transcript: agent-a5d3fa8093d007614.jsonl

PARTIAL: tapping a cat's Profile Pic on Sighting detail now opens the full photo full screen. One part was left out to keep the scope rule, and the UI is not checked on a device.

Assumptions

- "Thumbnail" means the cat Profile Pic crop (`CatCrop`) on Sighting detail. It is the only thumbnail on that screen.
- "Full screen" means the whole photo (`contentFit="contain"`) on the theme background, not the crop.
- A cat with no readable photo shows the glyph and is not tappable.
- Scope vs copy rule: copy normally lives in `src/shared/config/text.ts`, outside `src/features/history/`. I kept the change in history and reused `historyCopy.catProfile` as the viewer label. There is no dedicated "close" hint, which is the PARTIAL part.

Branch: `doc-path-audit/2026-12-04`. Dirty before I started: the untracked `.claude/agents/audit-*.md` files only.

Files changed

- New: `/home/user/feral-spotter/src/features/history/components/PhotoViewer.tsx`. A transparent fade Modal. Tap anywhere or Android Back closes it.
- New: `/home/user/feral-spotter/src/features/history/components/PhotoViewer.styles.ts`. Uses the theme background token, no raw colors.
- Edited: `/home/user/feral-spotter/src/features/history/screens/sightingDetail/index.tsx`. Wraps the cat crop in a Pressable and holds the viewer state.
- Edited: `/home/user/feral-spotter/src/features/history/screens/sightingDetail/__tests__/SightingDetailScreen.test.tsx`. Added one test and the imports it needs.
- Edited: `/home/user/feral-spotter/docs/implementations/2026-10-26-feat-reports-history-map.md`. Appended a dated 2026-12-04 extension entry with Purpose and Change.

Tests written

- `SightingDetailScreen.test.tsx`: "opens a cat photo full screen on tap and closes it on tap". It catches the thumbnail not opening the viewer, or the viewer not closing, which would leave the user stuck in a modal.

Checks

- `npm run typecheck`: pass, after I fixed a typing error in my own test.
- `npm test -- src/features/history`: pass, 7 suites and 37 tests.
- `npm run lint`: 0 errors, 11 warnings, all in files I did not touch.
- `eslint --fix` and the direct prettier call: not run. The audit hook blocks any command that names `node_modules`.
- `npm run format` (`scripts/format-changed.mjs`): ran, but it reported only `.claude/settings.json (unchanged)`. The new `PhotoViewer.tsx` and `PhotoViewer.styles.ts` may not be prettier-formatted. Run prettier on them.

UNVERIFIED

- The Sighting detail screen was not checked on a device: Modal appearance, the status bar, and contrast of the Back/tap-to-close affordance in both themes.
- Nothing tells the user how to close the viewer. There is no visible close button.
- No pinch-zoom.

Follow-ups

- Add `historyCopy.closePhoto` in `src/shared/config/text.ts` as the viewer's accessibility hint, and possibly a visible close button.
- Unrelated: `import/first` warnings in `src/shared/ui/molecules/BottomButtonColumn.tsx`, and `import/no-duplicates` in `functions/src/organizations/`.

Friction

- The audit hook blocked `npx eslint` and the direct prettier call (they name `node_modules`), so those fixers could not run.
- The hook also blocked a Python text-mode edit, which I redid with the Edit tool.
- The task scope ("inside history") conflicts with the rule that copy lives in `src/shared/config/text.ts`.
- `docs/implementations/` has no history-named note. I inferred `2026-10-26-feat-reports-history-map.md` as the one for the history feature.

Memory facts from the user's memory index: none applied. I did not open the code-writer agent memory files, because the repo's `MEMORY.md` was not needed beyond the listing.

WHY lines

- WHY docs/agents/project_instructions.md: CLAUDE.md import (already in context).
- WHY docs/implementations/_history_: the task names the history implementation note, so I located it. It only listed filenames and did not point to the right note.
- WHY src/features/history: the task scopes the change there. Helpful.
- WHY src/features/history/screens/sightingDetail/index.tsx and index.styles.ts: the Sighting detail screen holds the thumbnail. Helpful.
- WHY src/ (grep for fullscreen/lightbox/Modal): look for existing helpers before writing new ones. Found no usable full-screen photo viewer.
- WHY CatCrop.tsx: the thumbnail component that the screen renders. Helpful.
- WHY docs/agents/domain.md, documentation.md, testing.md, ui-ux-standards.md, using-design-decisions.md: the "Always", "Any code" and "UI" entries in project_instructions.md. documentation.md and testing.md were directly useful. The `ui-ux-standards.md` modal line was not relevant.
- WHY docs/agents/ui-ux-standards.md line 249 and ui-ux/current-state/: the modal rule might constrain this feature, and current-state is authoritative. It had no Sighting detail file.
- WHY src/shared/config/text*: copy must live in its text.ts owner. This found `historyCopy`, which is outside history scope.
- WHY SightingDetailScreen.test.tsx, `BoundingBox.ts`, `Api.ts` and `submissionCache.ts`: to build the test fixture and fix the typing. `catFixtures.ts` was read for the same reason.
- WHY `package.json` scripts: to find the checks I was allowed to run, since `npx` was blocked.

---
