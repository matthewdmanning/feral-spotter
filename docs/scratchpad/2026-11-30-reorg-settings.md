# Handoff: reorg-settings

Branch `reorg-settings` (pushed). Base: `claude/settings-email-management-p4090f` tip `6df87ee`.
`docs/scratchpad/` is gitignored; this file is force-added (`git add -f`) so it reaches the PC.
The earlier `2026-11-30-settings-email-management.md` never reached the repo; it stays local on the PC.
Full record: `docs/implementations/2026-11-30-reorg-settings.md`.

## Done

- Settings tab = hub: one card, three rows → `/settings/account`, `/settings/privacy`, `/settings/preferences` (root Stack, shared header).
- Account: Sign-In, Communications, Organizations (flag), Delete Account.
- Privacy and Data, in order:
  - Policies: Data Usage Agreement; hidden Privacy Policy + Data Policy links (`FEATURE_FLAGS.publishedPolicies = false`; `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_DATA_POLICY_URL`).
  - Analytics: Usage Analytics toggle → `setAnalyticsAccepted`.
  - Sharing + Organization permissions (flag).
  - Your Data: Download My Data, then Delete My Data.
- Preferences: Look and Feel, Photos.
- Download My Data:
  - Server `functions/src/export/` → callable `exportUserData`. JSON: Auth profile, consent snapshot + history, Sighting `metadata.json` + photo listing (no bytes), org memberships, sharing permissions, comments, reactions.
  - Client: folder picker (`Directory.pickDirectoryAsync`) → fetch → `feralspotter-data-YYYY-MM-DD.json` (`-2`… never overwrites).
  - Hidden until `EXPO_PUBLIC_EXPORT_USER_DATA_URL` is set.
- Pre-commit fix: `scripts/format-staged.mjs` re-adds with `-f`.

## Checks run

- `npm run typecheck`, `npx jest` (856), `functions` jest (184), emulator lane `src/export` + `src/erasure`, eslint 0 errors.
- Emulator lane command: `npx firebase emulators:exec --only auth,storage,firestore --project demo-feral-spotter "cd functions && npx jest -c jest.emulator.config.js --runInBand src/export"`.

## Next on the PC

1. Device drive with emulators: Settings hub → each page; Download My Data (Android SAF picker + iOS picker); analytics toggle.
2. Deploy `exportUserData`; add `EXPO_PUBLIC_EXPORT_USER_DATA_URL` to GitHub `production` vars and local env.
3. Write the Privacy Policy and Data Policy; set URLs; flip `publishedPolicies`.

## Open decisions (need user)

- Confirm edits to `governs:` paths and placement lines in `docs/agents/ui-ux/current-state/{email-opt-in,camera-capture-priority}.md` and `decision-records/{account-deletion,user-data-deletion,sign-in-method}.md`.
- Account page: danger card heading "Account" repeats the page title.
- PostHog-held analytics events are not in the export.

## Unverified

- No device pass: glass, header spacing, 2.0× text, both themes, native folder picker.
- `exportUserData` not deployed.

## Progress log

- 2026-11-30: hub + pages pushed.
- 2026-11-30: analytics toggle + hidden policies pushed (`a2d6848`).
- 2026-11-30: Download My Data (server + client) pushed.
- 2026-11-30: button renamed "Delete My Account"; design-doc proposal drafted in `2026-11-30-reorg-settings-design-doc-proposal.md` (awaiting confirmation).
