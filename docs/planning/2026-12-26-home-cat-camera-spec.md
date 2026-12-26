# Spec sketch: home cat camera

**Date:** 2026-12-26
**Status:** draft for review, nothing built
**Working name:** Home Cat Camera

## Purpose

Owners photograph their own cats at home. The app guides them through known
combinations of light, motion and distance, including ideal conditions. Each
photo is saved with the conditions it was taken under.

**Assumption:** the photos are for testing and improving how we photograph and
recognise cats. The request did not say so. If the goal is a consumer photo
app, the guided plan below is the wrong centre for it.

What this gives that Sightings cannot: the cat's identity is known, the same
cat appears in every condition, and there is an ideal photo to compare against.

## Decisions to confirm

| #   | Question                        | Recommendation                               | If you choose otherwise                                                               |
| --- | ------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | Which code base?                | Native Android, beside the native camera app | An Expo app adds iOS, but its camera screen is tied to the draft, location and upload |
| 2   | How do photos leave?            | v1 exports a ZIP through the share sheet     | Upload from day one needs sign-in, consent, rules and quota work first                |
| 3   | Who takes part?                 | A small group you know, on Android           | Public release needs the upload phase and a privacy review                            |
| 4   | Are the condition levels right? | The three-by-three-by-three grid below       | Change the grid before building; it shapes the data                                   |

Field conditions run on Android only, so an iPhone version would compare fewer
camera modes whichever code base is used.

## Terms

These are new. Add them to [domain.md](../agents/domain.md) if the spec is
accepted. This is not a Submission or a Sighting, so do not use those words.

- **Setup:** one combination of light, motion and distance.
- **Reference setup:** bright, still and near. These are the ideal conditions.
- **Capture plan:** the list of setups to shoot for one cat.
- **Field condition:** keeps its existing meaning, a camera config. A setup
  describes the room and the cat; a Field condition describes the camera.

## The conditions

| Axis     | Level 1 (ideal)              | Level 2                    | Level 3                |
| -------- | ---------------------------- | -------------------------- | ---------------------- |
| Light    | Bright: daylight by a window | Indoor: normal room lights | Dim: one lamp, evening |
| Motion   | Still: resting               | Slow: walking, grooming    | Fast: chasing a toy    |
| Distance | Near: about 1 m              | Middle: about 2.5 m        | Far: 5 m or more       |

That makes 27 setups, too many to ask of every owner. Split them:

- **Core set, 7 setups:** the Reference setup, then six that each change one
  axis. This shows what each condition costs by itself.
- **Extended set, 20 setups:** the remaining combinations, optional.

**Camera modes:** shoot three photos in Standard for every setup. Where a Field
condition fits, shoot three more in it: `fine_detail` for the Reference setup,
`low_light` for dim, `distant_motion` for fast. Add `night` for dim and still
where the phone has it. Without the Standard photos, a dim photo's quality
could not be separated from the mode that took it.

The core set is therefore 30 photos per cat, or 33 with Night. `fine_detail`
and `low_light` also save a DNG where supported. At the roughly 25 MB per DNG
in our [camera notes](../references/2026-11-15-android-camera-config-synthesis.md),
that is about 150 MB per cat, plus the JPEGs.

**Limit:** homes cannot reproduce the 10–20 m field distance. Home photos can be
scaled down to match a distant cat's size in pixels, but that does not reproduce
its noise or focus error. Do not treat Far as a field-distance test.

## User flow

1. **Welcome.** What is collected, what to keep out of frame, and cat safety.
2. **Add a cat.** Nickname, coat colour, pattern and hair length. Use the
   existing cat attribute values. Several cats are allowed.
3. **Capture plan.** A checklist for one cat, Reference setup first. Owners can
   do setups in any order, over many days, and skip any of them.
4. **Setup card.** One instruction, such as "Dim room, cat resting, about 1 m
   away". It shows the live light reading.
5. **Camera.** Shutter, tap to focus and pinch zoom. The app sets the mode and
   shows progress, such as "2 of 3". Lens is back only.
6. **Review.** Keep or retake. The owner confirms the light, motion and distance
   that actually happened, because cats do not follow plans. A photo that lands
   in a different setup counts there; it is not wasted.
7. **Export.** One ZIP per cat, sent through the share sheet.

Blurred and noisy photos are wanted. Review must not tell owners to retake a
photo for blur, only when the cat is missing or something private is visible.

### Cat safety and privacy

- Flash is always off. It would also change the light being tested. The
  existing app defaults to auto, so this must be set explicitly.
- Never ask owners to hold, chase or startle a cat. Fast motion means play.
- No location permission, and no GPS in photos or the manifest.
- Review reminds owners to check for people, screens, mail and addresses.
- Photos stay in the app until the owner exports or deletes them.

## What gets recorded

Every photo gets one record in `manifest.json`:

| Group    | Fields                                                    | Source                         |
| -------- | --------------------------------------------------------- | ------------------------------ |
| Identity | Random install ID, cat ID, photo ID, capture time         | App                            |
| Setup    | Planned and confirmed light, motion and distance          | Capture plan, owner            |
| Measured | Room light in lux                                         | Phone light sensor, if present |
| Exposure | Exposure time, ISO, aperture, focal length                | JPEG EXIF                      |
| Camera   | Phone model, requested mode, and all of `captureSettings` | Camera core                    |
| Files    | JPEG and DNG names, width, height, checksum               | App                            |

The manifest also carries a schema version and the app version.

The light sensor usually faces the owner, not the cat, so lux is supporting
evidence and never overrides the owner's answer. Set the lux bands from pilot
data. Distance is an estimate in v1.

## Reuse

| Piece                                                     | Use                                                      |
| --------------------------------------------------------- | -------------------------------------------------------- |
| Camera core (`CameraSessionController`, `FieldCondition`) | As is. It already accepts custom output folders          |
| `CapturedPhoto.captureSettings`                           | As is, copied into the manifest                          |
| `CameraPreviewContainer`, `SubjectBox`, `DecodeSampling`  | Move to a shared UI module                               |
| `PhotoSharer`                                             | Move, then extend to share a ZIP                         |
| `CameraScreen`, `ReviewScreen`, `CameraViewModel`         | Pattern only; the flow differs                           |
| `CaptureStorage`                                          | Not reused. It uses the cache and deletes after 24 hours |
| Upload admission, consent records, `storage.rules`        | Upload phase only, as patterns                           |

New code: cats, capture plan, setup card, light reading, manifest and ZIP.

### Where it goes

Add modules to the existing Gradle project, so both apps share one toolchain
and one CI workflow:

```
apps/feral-camera-android/
├── core/        # existing, shared camera core
├── camera-ui/   # new, pieces moved out of app/
├── app/         # existing native camera app
└── home-cat/    # new app, com.mmanning.homecatcamera
```

This follows [ADR 0010](../adr/0010-shared-android-camera-core.md): share the
code, do not copy it. It stretches the "one self-contained project each" rule in
[PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md), which needs a matching edit.

Photos live in permanent app storage. The plan and records need a small local
database; choose it at build time.

## Phases

1. **Check the unknowns** on a real phone, using the existing native camera app:
   - Do JPEGs contain exposure time and ISO in every mode? If not, the core must
     report them.
   - Does the light reading separate bright, indoor and dim rooms?
   - Can one person play with a cat and photograph it at the same time?
2. **Guided capture.** Cats, core set, camera, review and local storage.
3. **Export and pilot.** ZIP and manifest, then a few homes. Fix the levels.
4. **Extended set and upload,** only if the pilot data is useful.

### Upload phase, if it happens

Do not write to `submissions/`. That path allows 10 photos per folder and 250
Submissions per person for life, and home photos would mix with feral-cat data.
Use a separate path with its own quota, rules, deletion support and disclosure.
The current disclosure covers only Sightings.

## Done when

- An owner completes the core set for one cat with no help.
- Every exported photo has a manifest record, and every record has its files.
- Progress survives closing the app and restarting the phone.
- No exported file contains a location.
- Flash never fires.
- Deleting a cat deletes its photos and records from the app.

## Not in v1

iOS, sign-in, upload, analytics, video, automatic cat detection, box drawing,
photo-quality scores, and adding photos from the gallery.

## Not verified

- Nothing here was run on a device.
- EXIF contents and light-sensor accuracy vary by phone; phase 1 checks them.
- The Field conditions are still candidates, with no measured benefit yet.
