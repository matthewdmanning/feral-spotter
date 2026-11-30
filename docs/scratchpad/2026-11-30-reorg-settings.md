# Handoff: reorg-settings

Branch `reorg-settings` (pushed). Base: `claude/settings-email-management-p4090f` tip `6df87ee`.
`docs/scratchpad/` is gitignored; this file is force-added so it reaches the PC.
The earlier `2026-11-30-settings-email-management.md` never reached the repo; it stays local on the PC.

## Done

- Settings tab = hub: one card, three rows → `/settings/account`, `/settings/privacy`, `/settings/preferences` (root Stack, shared header).
- Account: Sign-In, Communications, Organizations (flag), Delete Account.
- Privacy and Data: Policies (Data Usage Agreement + hidden published-policy links), Analytics (Usage Analytics toggle), Sharing (flag), Your Data (Delete My Data).
- Preferences: Look and Feel, Photos.
- Hidden policies panel: `FEATURE_FLAGS.publishedPolicies = false`; URLs `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_DATA_POLICY_URL`. Flag on + URL set → link row.
- Usage Analytics toggle calls `setAnalyticsAccepted` (queues consent record; analytics gate closes at once).
- Implementation note: `docs/implementations/2026-11-30-reorg-settings.md`.

## In progress

- Download My Data on Privacy and Data. Status in the Progress log below.

## Open decisions (need user)

- Confirm edits to `governs:` paths and placement lines in `docs/agents/ui-ux/current-state/{email-opt-in,camera-capture-priority}.md` and `decision-records/{account-deletion,user-data-deletion,sign-in-method}.md`.
- Account page: danger card heading "Account" repeats the page title.

## Unverified

- No device pass: glass, header spacing, 2.0× text, both themes.

## Progress log

- 2026-11-30: hub + pages pushed; analytics toggle + hidden policies pushed.
