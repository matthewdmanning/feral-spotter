# Session: rules audit and embedded photo metadata

Date: 2026-12-26

## Commands Run

- /firebase-security-rules-auditor → score 4/5. Firestore denies all; Storage strict. Four minor findings. Report: `2026-12-26-issue-619-upload-grants-firestore-security-rules-audit.json` (repo root, untracked).
- Rules fix → `storage.rules` caps custom metadata at 64 keys; committed `057e4a0d` on `issue-619-upload-grants-firestore` (not pushed).
- Design Q&A → per-photo metadata embedding; issue #623 opened.
- Implementation → branch `issue-623-embed-photo-metadata`, commit `ca451ca5`, pushed. No PR.
- /capture → this file.

## Decisions

- Dropped the patch-time content-header pin: patches on current names pass through `isGrantedPhotoWrite`, and owners can re-upload with any headers anyway.
- `user_id` stays optional on create: photo uploads omit it until Submit.
- `metadata.json` shape needs no rules check: `validateFinalizedUpload` deletes invalid files.
- Embed on the server after Submit (user choice): uploads stay in the background; `ExifTool` writes JPEG and DNG in place.
- XMP only, EXIF untouched: domain.md says Photo EXIF is never rewritten.
- `photo_id` = existing `local_id` (expo-crypto UUIDv4); sent as `photo_ids` in `metadata.json`.
- MWG regions use box center (confirmed in ExifTool `convert_regions.config`) and the displayed frame (matches `cropProjection.ts` and `backups/crop.ts`).
- DNG gets id/time/location but no regions (framing may differ from the JPEG).
- Excluded from embedding: `report_injured`, `manual_time` (user), `photos_reviewed` (workflow state).
- Rename `location_type`→`location_source`, `time_type`→`time_source` app-wide plus `metadata.json` (user: greenfield). No device-store migration.
- Migration rewrites Storage `metadata.json` (precondition) and Firestore backups (transaction); rewrites re-run finalize triggers.

## Files Changed

- `storage.rules`, `__tests__/rules/storage.test.ts` — 64-key cap (on issue-619 branch).
- `functions/exiftool/photo-metadata.config` — XMP-feral namespace.
- `functions/src/photoMetadata/embeddedTags.ts`, `embedPhotoMetadata.ts` + test — builder and Storage adapter.
- `functions/src/index.ts` — `onSubmissionEmbedPhotoMetadata` trigger.
- `functions/src/migrations/renameSubmissionSourceFields.ts` + test; `scripts/migrate-submission-source-fields.mjs`.
- `functions/jest.firebase.js` — transpile `exiftool-vendored` (its `import()` broke under Jest).
- `functions/package.json` — `exiftool-vendored` 39.6.
- `src/shared/types/Api.ts`, `src/features/draft-submission/lib/payload.ts` — `photo_ids`.
- 29 app files — field rename, `setLocationSource`.
- `docs/agents/backend.md`, `docs/agents/domain.md`, `docs/implementations/2026-12-26-issue-623-embed-photo-metadata.md`.

## Open Issues

- Unverified: `perl` on the Cloud Functions Node 22 runtime (exiftool-vendored needs it on Linux).
- Unverified: DNG write (no fixture), HEIC-under-.jpg writes, emulator/device end-to-end.
- Unverified: whether MWG defines regions in the stored or displayed frame.
- Storage-write concurrency (finding 2) needs App Check; not done.
- `057e4a0d` (rules cap) not pushed; no PR for #623 or #619 fix.
- Dependabot: 70 alerts on main (4 critical).
- Untracked at repo root: two issue-619 audit files, `backups/`.

## Next Steps

1. Open a PR for #623 (`Closes #623`); push and PR the `057e4a0d` rules fix on issue-619.
2. Confirm `perl` exists in the deployed Functions runtime (deploy to dev, check `onSubmissionEmbedPhotoMetadata` logs).
3. Run `npm run emulators`, submit a Sighting with a DNG, and read the photo's XMP with ExifTool.
4. After deploying Functions to each project, build them and run `node scripts/migrate-submission-source-fields.mjs`, then `--apply`.
5. Drive the dev build on the Pixel 7 once the above lands.
