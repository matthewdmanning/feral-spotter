# Session: secrets, env files

Date: 2026-12-22

The `.agents/secrets.md` inventory, which is git-ignored, holds the key and resource details. This file is public, so it names keys only.

## Commands Run

- Dev build to the Pixel 7. The Map picker drew no tiles.
- Probed the Maps key with `X-Android-Package` / `X-Android-Cert` headers. Release package allowed, `.dev` refused.
- Created a new Maps key for the dev flavor and rebuilt with a clean prebuild. The map renders.
- Compared `.env.development.local` with the GitHub `development` and `production` variables, names only.
- Pushed four `EXPO_PUBLIC_*` variables and the `ANDROID_GEOLOCATOR` secret to GitHub `development`.

## Decisions

- Keep Expo's standard env file names and load order. Rejected `.env.dev.local` / `.env.prod.local`: SDK 58 ignores those names, so they need a custom loader.
- `.env.local` holds only values that are the same in debug and release builds. Values that differ go in `.env.development.local` or `.env.production.local`. The mode file wins over `.env.local`, so keep each key in one file.
- Quoting is irrelevant for booleans. Write `KEY=true`; the app compares the string `'true'`.
- The GitHub environment is the source of truth for variables. `env:pull` keeps local lines for keys GitHub does not send (secrets), and lists them.
- Prebuild fails when `ANDROID_GEOLOCATOR` is empty. The check is a config-plugin mod, so Metro, Jest and `expo config` still work without the key.
- The dev flavor gets its own Maps key, restricted to the `.dev` package. The release key stays release-only.
- Never push personal tool keys, `EXPO_TOKEN` or dead keys to GitHub. Per-session switches (`EXPO_PUBLIC_AUTH_MOCK`, `EXPO_PUBLIC_USE_FIREBASE_EMULATOR`) stay local (#549).
- Set secrets through Node stdin, not a PowerShell pipe, which may add a trailing newline.

## Files Changed

- `scripts/pull-github-variables.mjs`: keeps and lists local-only keys.
- `plugins/withRequiredMapsKey.js` (new), registered in `app.json`: stops prebuild without a Maps key.
- `.github/workflows/android-unit.yml`: stub `ANDROID_GEOLOCATOR` for the prebuild in CI.
- `docs/agents/builds.md`: env file roles, pull behavior, Maps key check.
- `.agents/secrets.md` (git-ignored): the dev Maps key entry.
- `.env.development.local` (git-ignored): restored the dev values for the web client ID and upload URL, then a pull.

## Open Issues

- The five tracked file changes are uncommitted. Branch not chosen: a new `fix-env-pull-keep-secrets` (recommended) or the current branch.
- No `.env.production.local` exists. Auto mode blocks agents from reading `.env.local`, so production env files are unchecked.
- builds.md still says to put settings in `.env.local` when a user cannot list GitHub variables.
- No implementation note for the pull script yet.
- #419 needs a release-build check on a device.
- `GOOGLE_AUTH_KEY` and `FIRE_BROWSER_KEY` are read nowhere in the app. They remain kept local keys.

## Next Steps

1. Choose the branch, commit the five files, and push. Load `git-workflow` first.
2. Run `npm run env:pull -- production`, then add `ANDROID_GEOLOCATOR` to `.env.production.local`.
3. Trim `.env.local` to values shared by both builds.
4. Delete `GOOGLE_AUTH_KEY` from the local env files, or document why it exists.
