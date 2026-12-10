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
