# Session: dev drive, annotate Confirm, and dev Function access

Date: 2026-12-23

Git state at start: commit `3babffd8`, branch `dev/tender-noether-0rz7ip`. Project IDs, URLs and keys are left out; this file is public.

## Commands Run

- Dev flavor debug build (`APP_VARIANT=dev`, clean prebuild) installed on the Pixel 7. The install failed at first because adb lost the phone during the 10-minute build. A reinstall with `adb install -r` worked.
- Metro started for the dev flavor, with an `adb reverse` tunnel on 8081.
- Researched PostHog and Firebase guidance for dev and test builds (Context7).
- Diagnosed annotate Confirm doing nothing on photo "3/6": read code, added temporary `[annotate]` logs, read Metro output, read the `react-native-reanimated-carousel` v4.0.3 source.
- Diagnosed 401s on every photo upload: Firebase Auth lookup, Cloud Run request logs, Cloud Run IAM settings.
- Turned off the Cloud Run Invoker IAM check on the 4 dev HTTP Functions.
- Deployed the 4 `onRequest` Functions to the dev project. The access step failed, as explained below.
- `/recap` (saved as `2026-24-12_recap.md` at the repo root).

## Decisions

- PostHog: a separate project for dev is recommended, but needs a paid plan. On one project, use "Filter out internal and test users".
- Firebase: separate projects per environment, not a test group. The dev flavor already follows this. App Distribution groups only send builds to testers.
- Annotate carousel: `loop={false}` and no `onSnapToItem`. With loop on (the library default), `scrollTo({ index })` spins a full lap once past half the list. After that the counter went stale and the Confirm guard (`useAnnotatePass.ts:155`) dropped every tap. Logs showed photo 5 on screen while the counter said 3/6. Swiping is off, so `advance()` and Previous set the index alone.
- Upload 401 cause: Cloud Run's IAM gate refused the app's Firebase token before the Function ran. The URL was right (dev project). The side agent's live-URL guess was wrong.
- Public access method: turn off the Invoker IAM check per service. Both projects sit under one organization whose policy refuses `allUsers`. `invoker: 'public'` in code makes every deploy fail at "set invoker". It was tried, then removed. The IAM-check setting survives later deploys.
- No dev-only route in `admitPhotoUpload`. It would not fix the 401. The Function saves no file, and dev uploads already go to the dev bucket.
- Places UI Kit is not needed. `searchPlaces` calls the Places API (New) REST endpoints from the server.
- Debug logging: tagged, `__DEV__`-only, one line per decision point, removed after diagnosis.

## Files Changed

- `src/features/annotate/screens/annotate/index.tsx`: `loop={false}`, removed `onSnapToItem` and the unused `setCurrentIndex`.
- `docs/agents/backend.md`: new "Public access for HTTP Functions" section. Why not `invoker: 'public'`, the `gcloud` step, and the after-deploy check.
- `functions/src/index.ts`: `invoker: 'public'` added, then removed. No net change.
- `src/features/annotate/hooks/useAnnotatePass.ts`, `useBoundingBoxFrame.ts`: temporary logs added, then removed. No net change.
- Cloud (dev project): Invoker IAM check off on `admitphotoupload`, `consentrecords`, `syncemailsubscription`, `organizationsapi`. The 4 Functions are redeployed with current code.
- `2026-24-12_recap.md` (repo root, untracked).

## Open Issues

- The carousel fix is not verified on the device. The Metro reload signal was unconfirmed, and the app was not in the foreground.
- Nothing from this session is committed. The tree also has changes from another session (`.gitignore`, `.maestro.md`, `.agents/`, `GEMINI.md`, `2026-12-24_punchlist.md`). Keep them out of this session's commits.
- New `onRequest` Functions will fail their first "set invoker" deploy step. Each needs the one-time `gcloud` command in `backend.md`.
- `searchPlaces` was not deployed to dev. A deploy needs the `PLACES_API_KEY` secret, which the user has now set. The key's restrictions are unchecked: a server call fails if the key is limited to Android apps.
- `syncemailsubscription` was not probed after the change.
- No test covers the carousel index staying in step with `advance()`.
- PostHog: unclear if dev and release builds report to the same project. The local dev key differs from the GitHub `development` value (hash compare only).
- Many Unistyles "2 unistyles styles" warnings on the annotate screen. They were not investigated.

## Next Steps

1. Open the dev app with Metro running, start a new annotate pass with 6 photos, and confirm all 6. Pass: the counter matches the photo, and Confirm advances to the end.
2. In the same pass, check that uploads succeed. Pass: no `[uploadAdmission] admission refused: 401` in Metro.
3. Commit the carousel fix and the `backend.md` section on a branch. Load `git-workflow` first, and leave out the other session's files.
4. Probe `syncemailsubscription` with one unsigned `POST`. Pass: a 401 with no Cloud Run message.
5. Check the Places key restrictions, then deploy `searchPlaces` to dev and turn off its IAM check.
