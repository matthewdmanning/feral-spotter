# Spec sketch: home cat camera

**Date:** 2026-12-26
**Status:** draft for review, nothing built
**Working name:** Home Cat Camera

## Purpose

An Android and iPhone app that collects photos of testers' own cats at home. The
photos have two uses:

1. **Compare camera settings** under known light, motion and distance.
2. **Train computer vision models.**

It is a data collection tool, not a consumer photo app. Testers are a small,
invited group.

## Settled by the owner, 2026-12-26

| Question   | Decision                                                              |
| ---------- | --------------------------------------------------------------------- |
| Purpose    | Camera settings tests and model training. Not personal photography    |
| Platforms  | Android and iPhone                                                    |
| Delivery   | Direct upload to a Google bucket separate from FeralSpotter's. No ZIP |
| Testers    | A small group                                                         |
| Conditions | Exact levels come later                                               |

## Still to answer

1. **What should the models learn?** Finding a cat, outlining it, or telling cats
   apart need different labels. This also decides who draws the labels.
2. **Is there an Apple Developer account and a Mac, or a paid iOS build
   service?** The repo has neither an iOS bundle identifier nor any CI that
   compiles Swift. iPhone testing cannot start without one.

## Terms

New terms, to add to [domain.md](../agents/domain.md) if this is accepted. These
photos are not Submissions or Sightings.

- **Setup:** one combination of light, motion and distance. It describes the
  room and the cat.
- **Reference setup:** the ideal conditions.
- **Camera config:** one named set of requested camera settings, for one
  platform. Android's Field conditions are examples.
- **Capture plan:** the versioned list of setups, and the camera configs to
  shoot in each.
- **Photo set:** the photos of one setup taken together, one or more per config.

## Capture plan

Because the conditions are not final, they are data, not code. The app downloads
the plan as JSON from the new bucket and keeps the last good copy offline. A
default plan ships with the app. Changing levels, configs or photo counts then
needs no new build. Every photo records its plan version, so old photos keep
their original meaning.

Placeholder grid, to show the shape only:

| Axis     | Ideal  | Harder | Hardest |
| -------- | ------ | ------ | ------- |
| Light    | Bright | Indoor | Dim     |
| Motion   | Still  | Slow   | Fast    |
| Distance | Near   | Middle | Far     |

Rules that hold whatever the levels are:

- Always include the Reference setup.
- Shoot a common baseline config in every setup. Otherwise the effect of the
  room cannot be separated from the effect of the settings.
- Rotate the config order between photo sets. The cat and light change during a
  set, so a fixed order would favour one config.
- Allow setups to be skipped. A cat will not perform all of them.

Homes cannot reproduce the 10–20 m field distance. Scaling a photo down matches a
distant cat's pixel size, but not its noise or focus error.

## Tester flow

1. **Sign in** with an invited email and password.
2. **Consent.** Covers camera tests, model training, storage and deletion.
3. **Add a cat.** Nickname, coat colour, pattern and hair length, using the
   existing cat attribute values. Several cats are allowed.
4. **Pick a setup** from the plan. One short instruction says what to do.
5. **Shoot.** The app switches configs itself and shows progress. It shoots the
   whole set before review, to keep the photos close in time.
6. **Review.** Confirm the light, motion and distance that actually happened.
   Delete photos with no cat, or with anything private in view.
7. **Upload.** Kept photos queue and upload in the background of normal use.
   Nothing uploads before review.

Blurred and noisy photos are wanted. Review never asks for a retake because of
blur.

**Camera rules:** flash is always off, because it changes the light being tested
and can disturb the cat. Pinch zoom is off: it only magnifies the preview on
Android, but crops the photo on iPhone. Back lens only.

**Cat safety:** never ask a tester to hold, chase or startle a cat. Fast motion
means play.

## Camera work

The existing camera module already runs on both platforms, but they are uneven.
This is the largest piece of work.

| Capability                      | Android today                            | iPhone today                |
| ------------------------------- | ---------------------------------------- | --------------------------- |
| Detail and motion priorities    | Yes                                      | Yes, with different meaning |
| Field conditions                | Four                                     | None                        |
| Unprocessed photo (DNG)         | In two Field conditions, where supported | None                        |
| Reports requested settings      | Yes, `captureSettings`                   | No                          |
| Reports actual exposure and ISO | Not from the module                      | Not from the module         |
| Fixed exposure time or ISO      | No                                       | No                          |

Work needed, in order:

1. **Report what ran, on both platforms:** exposure time, ISO, aperture, focal
   length and lens. Read them from the capture or the JPEG's EXIF. Without this
   a settings test cannot be trusted.
2. **iPhone `captureSettings`,** to match Android.
3. **iPhone DNG,** where the phone supports it.
4. **Explicit settings,** such as a shutter limit or fixed ISO, passed through
   the shared contract in `modules/native-identification-camera/src/types.ts`.
   Decide which ones once the first comparisons are in.

Items 1 to 3 are needed for v1. Until item 4, configs are limited to what each
platform already offers. A config never spans both platforms: the same name can
behave differently on each, so compare configs within a phone model.

All changes must leave FeralSpotter's defaults unchanged. A change to Android's
camera core also affects the native camera app.

## Upload and storage

**Recommendation:** a new bucket in the existing Firebase project. It reuses
sign-in and deployment. Create it through Firebase: an imported bucket once
failed with a 412 permission error
([ADR 0005](../adr/0005-firebase-storage-for-uploads.md)).

```
home-cats/{uid}/{catId}/{photoId}/photo.jpg
home-cats/{uid}/{catId}/{photoId}/raw.dng       # when present
home-cats/{uid}/{catId}/{photoId}/record.json   # written last
plans/current.json                              # read-only to testers
```

- `record.json` marks a photo as complete. A scheduled job removes old photos
  that never got one. FeralSpotter's sweep uses the same idea.
- Files upload byte for byte. No resizing or recompression.
- The app keeps its copy until all of a photo's files are stored.
- Uploads wait for Wi-Fi by default. A DNG is roughly 25 MB in our
  [camera notes](../references/2026-11-15-android-camera-config-synthesis.md).
- The new bucket gets its own rules file and deploy target. Firebase supports
  [separate targets per bucket](https://firebase.google.com/docs/cli/targets).
- Rules allow only invited testers, their own folder, known file names, image
  types and size limits. Use a separate tester claim, so FeralSpotter testers
  are not let in by accident.
- FeralSpotter's quota ledger is not reused. An invited group plus size limits
  and a budget alert is enough at this scale. Add quotas before any wider
  release.

**Shared accounts:** one Firebase project means one account can use both apps.
Deleting that account in either app must delete data in both buckets. The
current deletion code covers only FeralSpotter's bucket, so extend it before
the first tester uploads.

## What each photo records

| Group    | Fields                                                             |
| -------- | ------------------------------------------------------------------ |
| Identity | Photo, cat and photo set IDs, account ID, capture time             |
| Plan     | Plan version, planned setup, confirmed setup, order within the set |
| Camera   | Config name, requested settings, actual settings                   |
| Phone    | Platform, model, OS version, app version                           |
| Files    | Names, dimensions, sizes, checksums                                |

Include a schema version. Android can add a room light reading from its light
sensor where present. Treat it as optional: this spec assumes no iPhone
equivalent.

## Using the photos for training

- Split training and test data by household, never by photo. Photos in one set
  are near copies, so a random split would make a model look better than it is.
- Keep the raw collection unchanged. Labels go in separate files that point to
  photo IDs.
- Label outside the app in v1. The existing Box Annotation screen is tied to a
  Sighting draft, so reusing it is real work.
- Home photos show pets in rooms, not feral cats outdoors. Test any model on
  field photos before using it there.

## Privacy

- New consent text is needed. The current text covers Sightings only.
- Say plainly that photos train models, who can see them, and how long they are
  kept.
- Say that deletion removes stored photos, but cannot undo a model already
  trained on them. Keep a list of the photo IDs behind each trained model.
- Request no location permission. Check that uploaded files contain no GPS.
- Review reminds testers to look for people, screens, mail and addresses.

## Code

One Expo app in this repo, separate from FeralSpotter's:

```
apps/home-cat/          # new Expo app: own app config, package.json and routes
modules/                # existing camera module, shared
src/shared/             # existing UI kit and theme, shared
functions/              # new functions for the tester claim, sweep and deletion
storage.home-cat.rules  # new
```

| Existing piece                         | Use                                                   |
| -------------------------------------- | ----------------------------------------------------- |
| `modules/native-identification-camera` | Shared, extended as above                             |
| `src/shared/ui`, themes, cat types     | Shared                                                |
| Email sign-in and consent records      | Reuse the approach; new consent kind and text         |
| Upload queue and `firebaseUpload.ts`   | Pattern only; both assume Submissions and photo slots |
| Camera screen and its hooks            | Pattern only; tied to the draft, location and upload  |
| `apps/feral-camera-android`            | Not used; it has no iPhone version                    |

**Why not a FeralSpotter build variant?** It would carry the Sighting code,
location permission and release schedule into a research tool.

**Needs a proof first:** Expo can link local modules from a
[configured folder](https://docs.expo.dev/modules/autolinking/), so the new app
should be able to use `modules/` in place. If that fails, make the camera module
a shared package, which is Expo's
[advice for several apps](https://docs.expo.dev/workflow/customizing/).

[PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) says apps under `apps/` are fully
native and never import from `src/`. This plan needs an exception for
`src/shared/`, recorded in a new ADR with the bucket decision.

## Phases

1. **Proof.** An empty app builds and opens the shared camera on one Android
   phone and one iPhone. Answer the two open questions.
2. **Trustworthy captures.** Camera work items 1 to 3.
3. **Collection.** Sign-in, consent, cats, plan, capture and review.
4. **Upload.** New bucket, rules, queue, sweep and deletion.
5. **Pilot.** The owner sets the real plan. Two or three homes test it. Check the
   data can answer a settings question before inviting everyone.
6. **Explicit settings and labels,** guided by the pilot.

## Done when

- A tester completes a photo set on Android and on iPhone with no help.
- Every stored photo has its requested and actual settings.
- A changed plan reaches phones without a new build.
- Photos taken offline upload later, including after a restart.
- An account that was not invited cannot read or write the bucket.
- No photo reaches FeralSpotter's bucket.
- Deleting an account removes its photos from the new bucket.
- No uploaded file contains a location, and flash never fires.

## Not in v1

Public release, analytics, video, front camera, gallery imports, on-device cat
detection, and drawing labels in the app.

## Not verified

- Nothing here was built or run on a device.
- The two-app Expo setup is untested in this repo.
- Which iPhones and Android phones can give DNG and exact exposure data.
- The Field conditions are still candidates, with no measured benefit yet.
