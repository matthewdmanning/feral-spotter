# Spec sketch: home cat camera

**Date:** 2026-12-26
**Status:** draft for review, nothing built
**Working name:** Home Cat Camera

## Purpose

An Android and iPhone app that collects photos of people's own cats at home,
with the conditions and camera settings of each photo. It only collects data.
Training, testing and labelling models happen elsewhere.

The photos serve two uses, which shape what the app asks for:

1. **Comparing camera settings** under known light, motion and distance.
2. **Computer vision** that tells cats apart (re-identification) and locates body
   key points.

It is not a personal photo app. It starts with a small invited group and will
later be released to the public.

## Settled by the owner, 2026-12-26

| Question         | Decision                                                              |
| ---------------- | --------------------------------------------------------------------- |
| Scope            | Data collection only                                                  |
| Model goals      | Re-identification and key points                                      |
| Platforms        | Android and iPhone                                                    |
| Delivery         | Direct upload to a Google bucket separate from FeralSpotter's. No ZIP |
| Audience         | A small group first, the public later                                 |
| Conditions       | Exact levels come later                                               |
| Exposure and ISO | Recorded by FeralSpotter too, with shared code                        |

## Still to answer

1. **Where is the latest iPhone camera work?** See
   [Camera work](#camera-work). No pushed branch has more than `main`.
2. **Is there an Apple Developer account and a Mac, or a paid iOS build
   service?** The repo has neither an iOS bundle identifier nor any CI that
   compiles Swift.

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
   existing cat attribute values. Then shoot its identity set.
4. **Pick a setup** from the plan. One short instruction says what to do.
5. **Shoot.** The app switches configs itself and shows progress. It shoots the
   whole set before review, to keep the photos close in time.
6. **Review.** Confirm the cat, view, light, motion and distance that actually
   happened.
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

Both apps share one camera module, so this work belongs in that module and
FeralSpotter gets it too.

What `main` has today:

| Capability                    | Android                                  | iPhone                      |
| ----------------------------- | ---------------------------------------- | --------------------------- |
| Preview, capture, focus, zoom | Yes                                      | Yes                         |
| Detail and motion priorities  | Yes                                      | Yes, with different meaning |
| Reports requested settings    | Yes, `captureSettings`                   | No                          |
| Reports actual exposure, ISO  | No                                       | No                          |
| Unprocessed photo (DNG)       | In two Field conditions, where supported | No                          |
| Field conditions              | Four                                     | No                          |
| Fixed exposure time or ISO    | No                                       | No                          |

**The iPhone work may be further along than this.** The owner reports it is
almost finished, possibly on another branch. On 2026-12-26 no pushed branch had
newer iPhone code than `main`, and no pushed commit had iPhone DNG, ISO or
`captureSettings` code. Find and push that work before planning the gaps below.

Work needed, in order:

1. **Actual exposure and ISO, on both platforms, in FeralSpotter first.** Also
   aperture, focal length and lens. Return them in `captureSettings`.
   FeralSpotter already copies every entry there onto the stored photo, so it
   needs little app code. Ship this as its own FeralSpotter change.
2. **The rest of `captureSettings` on iPhone,** to match Android.
3. **iPhone DNG,** where the phone supports it.
4. **Explicit settings,** such as a shutter limit or fixed ISO, passed through
   `modules/native-identification-camera/src/types.ts`. Choose them after the
   first comparisons.

Items 1 to 3 are needed for v1. A config never spans both platforms: the same
name can behave differently on each, so compare configs within a phone model.

FeralSpotter's capture defaults must not change. A change to Android's camera
core also affects the native camera app.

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
- For the invited group, size limits and a budget alert are enough. The public
  release needs per-person quotas; see [Public release](#public-release).

**Shared accounts:** one Firebase project means one account can use both apps.
Deleting that account in either app must delete data in both buckets. The
current deletion code covers only FeralSpotter's bucket, so extend it before
the first tester uploads.

## What each photo records

| Group    | Fields                                                             |
| -------- | ------------------------------------------------------------------ |
| Identity | Photo, cat, household and photo set IDs, account ID, capture time  |
| Cat      | View, whole body or not, partly hidden, collar, other cats present |
| Plan     | Plan version, planned setup, confirmed setup, order within the set |
| Camera   | Config name, requested settings, actual settings                   |
| Phone    | Platform, model, OS version, app version                           |
| Files    | Names, dimensions, sizes, checksums                                |

Include a schema version. Android can add a room light reading from its light
sensor where present. Treat it as optional: this spec assumes no iPhone
equivalent.

## What the model goals ask of collection

**Re-identification** needs the same cat many times, looking different, with its
identity always right:

- Adding a cat starts with an **identity set**: left side, right side, front and
  face, in good light. Coat markings differ by side.
- Prompt for the same cat again on later days and in other rooms. Many photos
  from one sitting are near copies and add little.
- One cat gets one ID per household. Two people in one home should join the same
  household, not add the same cat twice.
- With several cats in the home, the tester confirms which cat is shown. Photos
  with more than one cat are marked as such.
- Record whether the cat wears a collar. It can identify a cat by accident.

**Key points** need visible bodies in varied poses:

- Ask for the whole body in frame in most photos.
- Vary the pose: standing, walking, sitting, lying and stretching.
- Record the view: left, right, front, back or above.
- Keep partly hidden cats, but mark them.

The app does not draw key points or boxes.

## Privacy

- New consent text is needed. The current text covers Sightings only.
- Say plainly that photos are used for camera research and computer vision, who
  can see them, and how long they are kept.
- Say that deletion removes stored photos, but cannot undo research already done
  with them.
- Request no location permission. Check that uploaded files contain no GPS.
- Review reminds people to look for people, screens, mail and addresses.

An unmerged proposal for per-purpose consent exists on the
`docs/data-use-consent-tags` pull request (#540). Settle it before public
release, because consent cannot be widened later for photos already collected.

## Public release

Not in v1, but v1 must not block it. Collect these from day one, because they
cannot be added to old photos: consent version, household, schema version and
plan version.

Before opening to the public, add:

- Open registration, with Google and Apple sign-in.
- Per-person upload quotas, following FeralSpotter's upload admission.
- A way to find and remove photos that are not cats, or that show people.
- In-app account deletion, a published privacy policy and store listings.
- A budget for storage at public scale. DNGs dominate it, so the plan decides
  which setups save them.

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

1. **FeralSpotter change.** Actual exposure and ISO in the shared camera module.
2. **Proof.** An empty app builds and opens the shared camera on one Android
   phone and one iPhone. The remaining camera gaps are closed.
3. **Collection.** Sign-in, consent, cats, plan, capture and review.
4. **Upload.** New bucket, rules, queue, sweep and deletion.
5. **Pilot.** The owner sets the real plan. Two or three homes test it. Check the
   data can answer a settings question before inviting everyone.
6. **Explicit settings,** guided by the pilot.
7. **Public release.**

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

Public release, analytics, video, front camera, gallery imports and on-device cat
detection. Labelling, training and testing models are never part of this app.

## Not verified

- Nothing here was built or run on a device.
- The two-app Expo setup is untested in this repo.
- Which iPhones and Android phones can give DNG and exact exposure data.
- The Field conditions are still candidates, with no measured benefit yet.
