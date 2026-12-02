# Branch review: device permission history and sharing decisions

Reviewed 2026-12-02 on `ccr-84637ae6-rod45i` at `d3c0295`, against base `70cb112`.
Basis: source and published type definitions. No tests, typecheck or device run
(`node_modules` absent).

## Scope

Two commits: device-permission observations as consent records (disclosure v3),
versioned sharing decisions with an explicit decline, and `PRIVACY.md`.

## Matches storage best practice (outside sources)

- Consent is versioned and the store migrates old data.
- Records are keyed per user ID.
- A retried send creates no duplicate event (client UUID as event id).

## Findings

Each item was checked against published type definitions
(`expo-location@58.0.20`, `expo-image-picker@58.0.10`,
`react-native-vision-camera@5.2.5`) or the source.

### P2

1. **Local data survives erasure (confirmed).** Nothing in the Delete My Data
   path touches the consent store. `devicePermissionStatuses`,
   `permissionInstallationIds` and unsent `devicePermissionRecords` stay on the
   device, keyed by the erased uid. Only a 410 response clears the queue
   (`accountConsent.ts:154`). `PRIVACY.md` promises server-side removal only.
2. **Domain docs are stale (confirmed).** `docs/agents/domain.md:115` defines
   Consent record as disclosure, analytics or email only. ADR-0009 is unchanged.
3. **Decline is not validated (confirmed).** A grant calls `readOrganization`
   (`api.ts:93`). A decline checks only `validId`, so any well-formed ID is
   accepted and counts toward the 20,000 mutation cap.

### P3

4. **Camera screens bypass the gate (confirmed).** `LegacyCameraScreen` and
   `NativeCameraScreen` record permissions themselves. Recorded values are
   `authorized` or `denied`, so `restricted` and `not-determined` are lost on
   that path. `LegacyCameraScreen` has a redundant `const granted = response`.
5. **Status regex can drift (risk only).** The server regex covers every value
   the libraries emit today. A new library value would be answered 400 and
   dropped by the client. Share one status list to prevent this.

### Resolved, no action

- **`response.ios?.accuracy`:** exists as `'full' | 'reduced'`. The typecheck
  risk is gone.
- **Status regex coverage:** vision-camera emits `not-determined`,
  `authorized`, `denied`, `restricted`. Location emits `granted`, `denied`,
  `undetermined` with `fine`, `coarse`, `none`, `full`, `reduced`,
  `whenInUse`, `always`. Library adds `all`, `limited`, `none`. All match.
- **Status dedupe alternation:** the check path and the screens both record
  `authorized`, so there is no alternation. Only the loss in item 4 remains.
- **Duplicate kind lists:** `ConsentKind` is already duplicated between client
  and `functions/`. The new lists follow that precedent.

## Not verified

Typecheck, Jest, emulator tests and a device run (`node_modules` absent).

## Follow-up

Fix items 1-4 first.
