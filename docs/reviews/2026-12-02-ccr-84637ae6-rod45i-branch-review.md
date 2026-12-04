# Branch review: device permission history and sharing decisions

Reviewed 2026-12-02 on `ccr-84637ae6-rod45i` at `d3c0295`, against base `70cb112`.
Basis: source and published type definitions. Fixes verified after install.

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

1. **Local data survives erasure (withdrawn: finding was wrong).** Account
   deletion calls `wipeDeviceData` (`accountDeletion.ts`), which resets
   `useConsentStore` to its initial state and clears AsyncStorage. That covers
   `devicePermissionStatuses`, `permissionInstallationIds` and
   `devicePermissionRecords`. Delete My Data keeps the account, so keeping its
   history is correct. Added `wipeDeviceData.test.ts` to pin the behavior.
2. **Domain docs are stale (fixed).** ADR-0009 now has a 2026-12-02 amendment
   for device permission observations. The owner asked for no `domain.md` edit,
   so the glossary is unchanged and its Consent record entry stays as written.
3. **Decline is not validated (fixed).** A decline now calls `readOrganization`
   as a grant does, so an unknown organization answers 404 and writes no
   receipt. The directory version is not checked: the decision records the
   version the user saw. The emulator test covers the 404.

### P3

4. **Camera screens bypass the gate (fixed).** `recordCameraRequest` is now the
   one writer for the gate and both screens. The redundant variable is gone.
   A completed request is granted or denied, so no other status applies there.
5. **Status regex can drift (fixed).** The regex is replaced by word lists in
   `consentRecords.ts` and `permissionHistory.ts`. Adapters build statuses with
   `permissionStatus()`, so a new library value fails typecheck. A test compares
   the two lists and the grammar.

### Found while fixing

6. **A branch test failed (fixed).** `organizationSubmission.test.tsx` expected
   an empty outbox after "Don't share this sighting". The branch now queues a
   decline there, so the test expects it.
7. **Lint errors on the branch (fixed).** `permissionHistory.ts` imported the
   adapters that import it back (`import/no-cycle`), and `auth` imported
   `permissions` against the layering rule. `observeDevicePermissions` moved to
   its own file, and its foreground effect moved to `DevicePermissionRuntime`
   in `features/permissions`, mounted in `AppProviders`.

### Follow-up review of `daff38f` (PR comment, 2026-12-03)

8. **A decline named no Sighting (fixed).** The receipt, wire body and
   handler carried no Submission id, and clearing every box hid the button.
   The decline now lives in the draft and is sent with the Sighting, with its
   cloud id. The button stays visible while organizations are offered. The
   service requires a valid, existing Sighting. A stateful flow test covers the
   cleared-boxes path, `organizationSubmission.test.tsx` covers the send, and
   the emulator test covers the 400 and 404 cases.
9. **No baseline after accepting v3 (fixed).** `DevicePermissionRuntime`
   watched `accepted` only. It now watches acceptance of the current version.
   The new test fails under the old condition.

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

## Verification

Passed: `npm run typecheck`, `functions` typecheck, app and functions Jest,
and the Firebase emulator suites (`npm run test:organizations:emulator`).
Not run: lint over the whole repo, and a device run.

## Follow-up

None open.

## Sources

Settings-storage research, outside sources only:

- [Expo storage best practices](https://www.mintlify.com/Thereallo1026/expo-native-storage/guides/best-practices):
  small values, namespaced keys.
- [Android Developers Blog: prefer DataStore](https://android-developers.googleblog.com/2020/09/prefer-storing-data-with-jetpack.html):
  SharedPreferences blocks the UI thread. DataStore is off-thread and transactional.
- [State-sync persistence migration](https://777genius.github.io/state-sync/examples/persistence-migration):
  schema version, chained migrations, default fallback.
- [OpenProject local preferences wiki](https://community.openproject.org/projects/MOB/wiki/local-preferences-storage):
  per-user and app-wide scope, keyed by user ID.
- [Android backup guide](https://developer.android.com/identity/data/backup):
  settings restore on a new device.

Gaps: no source found on cross-device conflict resolution, Apple UserDefaults
or iCloud key-value storage.

Type definitions checked (npm packages, read locally):

- `expo-location@58.0.20`, `build/Location.types.d.ts`:
  `PermissionDetailsLocationIOS`, `PermissionDetailsLocationAndroid`.
- `expo-image-picker@58.0.10`, `build/ImagePicker.types.d.ts`: `accessPrivileges`.
- `react-native-vision-camera@5.2.5`,
  `lib/specs/common-types/PermissionStatus.d.ts`: `PermissionStatus`.
