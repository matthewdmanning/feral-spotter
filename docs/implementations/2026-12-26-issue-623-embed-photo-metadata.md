# Embedded Sighting metadata in each photo file

**Scope:** feature
**Issues/spec:** #623
**Date:** 2026-12-26
**Branch/PR:** `issue-623-embed-photo-metadata`

## Scope

**In scope:**

- [x] Server writes each photo's Sighting data into its XMP after Submit.
- [x] `photo_ids` in `metadata.json`: each photo's `local_id`, keyed by JPEG path.
- [x] Rename `location_type` → `location_source`, `time_type` → `time_source`, app-wide and in `metadata.json`.
- [x] Migration script for stored `metadata.json` files and Firestore submission backups.

**Out of scope / not addressed:**

- `report_injured` and `manual_time` are not embedded, by request.
- `photos_reviewed` is not embedded. It is workflow state, not a fact about the photo.
- Saved drafts and the saved upload queue on devices are not migrated. The app has no users yet.

## Intent

**Purpose:** a downloaded photo keeps its time, location and cats. Before this, that data lived only in Storage custom metadata and `metadata.json`.

## Design decisions and reasoning

### Embed on the server, after Submit

- **Decision:** `onSubmissionEmbedPhotoMetadata` runs when `metadata.json` finalizes. It rewrites each photo with ExifTool.
- **Reason:** photos upload in the background before Submit, and most of the data exists only at Submit. Android `ExifInterface` cannot write DNG.
- **Affected journey/state:** none on the device. The photo gains a new Storage generation after the Sighting is sent.

### XMP only; EXIF untouched

- **Decision:** every field goes in XMP. Photo EXIF is never rewritten (domain.md).
- **Reason:** domain.md defines Photo EXIF as read-only. Standard EXIF GPS or `DateTimeOriginal` would overwrite the camera's values.

### `photo_id` is the photo's `local_id`

- **Decision:** reuse `local_id`. It is `expo-crypto` `randomUUID()`, a UUIDv4 from a secure random source, set at capture or pick.
- **Reason:** 122 random bits. Across a billion photos the chance of a clash is about 10⁻¹⁹. It also stays the same when the server rewrites the file. A content hash would not.

### Boxes are copied as uploaded

- **Decision:** each box goes into `XMP-feral:CatBoxes` as uploaded: `lowerLeftX`, `lowerLeftY`, `upperRightX`, `upperRightY`. Its cat's fields ride in the same entry.
- **Reason:** per-photo fields are computer-vision training data. Training does not use the profile photo choice, so it stays in `metadata.json` only.

### One `time_source` per photo

- **Decision:** embed each photo's own `time_source` (`capture`/`exif`/`manual`/`unknown`), not the Sighting-wide one.
- **Reason:** it is more exact. Renaming the Sighting's `time_type` to `time_source` would put two fields with the same name side by side.

## What shipped

- `functions/exiftool/photo-metadata.config`: ExifTool's `XMP-feral` namespace.
- `functions/src/photoMetadata/embeddedTags.ts`: pure per-photo tag builder.
- `functions/src/photoMetadata/embedPhotoMetadata.ts`: downloads, writes, and saves with an `ifGenerationMatch` precondition. Skips photos already embedded from this `metadata.json` generation.
- `functions/src/index.ts`: `onSubmissionEmbedPhotoMetadata` (1 GiB, concurrency 1, retries on).
- `functions/src/migrations/renameSubmissionSourceFields.ts` and `scripts/migrate-submission-source-fields.mjs`.
- `src/features/draft-submission/lib/payload.ts`, `src/shared/types/Api.ts`: `photo_ids`.
- Rename across 29 app files, plus `setLocationType` → `setLocationSource`.
- `functions/jest.firebase.js`: transpile `exiftool-vendored`. It finds its binary with `import()`, which Jest's CommonJS runtime cannot run.

## Tests

| Test file                                                                 | What it verifies                                                                                                                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `functions/src/photoMetadata/__tests__/embedPhotoMetadata.test.ts`        | Real ExifTool writes the `XMP-feral` fields and an unconverted box into a JPEG. No `manual_time` or injured field. A DNG gets its JPEG's id, time and location, but no boxes. |
| `functions/src/migrations/__tests__/renameSubmissionSourceFields.test.ts` | The rename moves both fields and keeps photo time sources. It keeps a value already under the new name. It skips files with nothing to change.                                |

**Not tested:**

- A DNG write. There is no DNG fixture.
- The Storage adapter and the migration runner against emulators.

## Verification status

**Run and passing:**

- [x] Type checking: `npm run typecheck`, `npx tsc --noEmit` in `functions/`
- [x] Unit tests: `npx jest` in `functions/` (203); app `npx jest src/features/draft-submission src/shared src/features/library-picker` (439)
- [x] Lint: `npx eslint` on changed files
- [x] Formatting: `npx prettier --check` on changed files

- [x] `perl` ships in the Cloud Functions Ubuntu 22.04 base image (Google's Node.js system packages page).
- [x] HEIF stored under a `.jpg` name: ExifTool refuses the write ("Not a valid JPG"), and the photo stays as uploaded. Tested locally with an AVIF.

**Unverified:**

- An end-to-end emulator or device run.
- A DNG write. There is no DNG fixture.

## Graveyard: pivots and corrections

### Jest hang

- **Finding:** under Jest, `exiftool-vendored` reported "Failed to find ExifTool installation" and the test hung.
- **Impact:** a longer test timeout did not help.
- **Resolution:** transpile the package in `jest.firebase.js`, the same fix used for firebase-admin's ESM dependencies.

## Follow-ups and known limitations

- [ ] Deploy the Functions, then run the migration with `--apply` on each project.
- Each photo rewrite adds a Storage generation and a few KB to the person's stored bytes.
