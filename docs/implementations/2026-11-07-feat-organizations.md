# Organizations: directory and permissions

**Scope:** Feature. **Updated:** 2026-11-09.
**Spec:** [Organization membership and sharing](../planning/organization-membership-and-sharing.md).
**Architecture:** [Firestore organization data](../adr/0008-firestore-for-organizations.md).

## Current behavior

- The organization directory provides versioned geographic coverage and a device cache. Coverage checks support overlapping organizations, polygon holes, boundaries, and the dateline.
- Sharing is explicit for each Sighting. Cat count and an approximate area are included; name, email, phone, cat details, precise location, and photos are optional. Anonymous defaults on and suppresses contact fields.
- Saved preferences suggest choices; each Sighting requires fresh confirmation. Location, organization, catalog, account, or relevant permission changes require review.
- The case-sensitive PostHog flag `Organizations` controls sharing availability. Flag evaluation is independent of analytics consent. The flag is not an authorization boundary; revocation remains available when sharing is off.
- Membership and sharing are separate subfeatures. Core organization permission stores contain no membership or sharing-screen logic. The composition root connects active membership to shared-view access.

## Firestore data

Organization data is accessed through the authenticated Functions API and Admin SDK. Firestore Rules deny direct client reads and writes.

- `organizations` and `organizationCatalog/current`: directory records and catalog version. Geometry is stored as unindexed `coverageJson`.
- `organizationPermissions`: one consent snapshot per owner, organization, and Submission, keyed by an opaque hash.
- `organizationAccounts/{uid}`: admission counters and the account-deletion guard; `states` and `mutations` subcollections contain epochs, transition locks, and idempotency receipts.
- `organizationMemberships` and `organizationInvites`: individual memberships and hashed invite codes, owned by the membership feature.

Submission metadata and photos use Cloud Storage. Member views use explicit projections; raw Submission records and source photo URLs are never returned.

## Permissions and erasure

The server verifies Firebase ID tokens, ownership, organization availability, coverage, current consent, and revocation state. Member-facing reads also require active membership. Shared reads use indexed queries, document-key pagination, and consistent owner-state checks.

Permission writes and retry receipts commit transactionally. Individual revocation records a tombstone; organization-wide revocation advances an epoch. Stale or concurrent grants cannot restore access. Retained-consent replacement commits atomically within 400 records / 8 MiB.

Account erasure immediately blocks organization writes and hides names and shares. It then removes memberships, permissions, receipts, and transition data, before optional Sighting deletion and final Auth deletion. Only a minimal write-denial tombstone remains.

Revocation stops subsequent access. Copies already received cannot be recalled.

## Async behavior and setup

User-scoped permission synchronization persists pending actions, prioritizes revocations, and requires renewed review after relevant changes. Initial loading, refresh, empty, offline, forbidden, and retryable failure states are distinct. Reads cancel on blur, background, or account changes. Mutations are single-flight and reconcile ambiguous responses against durable server state.

The client deadline is 15 seconds. The HTTP function uses 512 MiB, concurrency 1, and a 60-second deadline. Photo delivery rechecks authorization and strips embedded metadata. Functions builds clean generated output before compiling.

See the spec's [fresh Firestore setup](../planning/organization-membership-and-sharing.md#fresh-firestore-setup). Publish the actual catalog with `scripts/publish-organization-catalog.mjs`; no fictional organizations are seeded. A publication marker prevents partially updated directories from being read.

## Verification

- Client: 120 suites / 550 tests; Functions: 8 suites / 65 tests.
- Auth/Firestore/Storage integration: 23 scenarios; Rules: 24 tests.
- App/server/test type checks, Functions build, focused lint, formatting, and diff checks pass.
- Live provisioning, deployment, native compilation, and physical-device checks were not performed.

Feature details: [membership](2026-11-09-feat-organization-membership.md) and [sharing](2026-11-09-feat-organization-sharing.md).

## 2026-11-09 — refactor

**Purpose:** follow TanStack Query's testing guidance: one client per test, injected through context.
**Change:** `AppProviders` mounts `QueryClientProvider` with `createQueryClient()` (`src/shared/lib/queryClient.ts`). Organization hooks read the client via `useQueryClient()` instead of a module singleton. Tests wrap renders with `queryWrapper()` (`src/test-utils/queryClient.tsx`); `jest.setup.js` no longer clears a shared cache. Verified: 121 suites / 551 tests, typecheck, lint. Not verified on device.

## 2026-11-11 — fix

**Purpose:** Address review findings F10/F11 without changing sharing consent,
rollout gates or persistence semantics.
**Change:** Sighting sharing sits immediately after location/time, before the cat
list. Name, email and phone content appears immediately under the corresponding
sharing choice. Organization cards share the card radius, heading role and
host-owned spacing used by their screens. The sharing Save action remains local
to its card; Settings' photo Save/Discard is now local to its own group.
Existing organization management/sharing journeys remain the interaction coverage.
See [shared layout changes](2026-10-28-ui-component-spacing-alignment.md) and the
[review](../reviews/2026-11-11-review-ui-ux.md) for the verification matrix.

## 2026-11-11 — refactor

**Purpose:** Centralize the sharing/permission strings and templates identified in SP2.
**Change:** Existing organization UI and helpers consume the organization namespace
in shared text configuration. Complete Share-field labels replace noun lowercasing.
Dynamic coverage dates retain device-locale formatting; inserted catalog/account
values use named slots and are not reinterpreted as template syntax. The existing
management journey now verifies a catalog name containing literal replacement
characters and braces survives the review dialog. Authorization, coverage,
rollout and outbox behavior are unchanged. See [shared UI work](2026-10-28-ui-component-spacing-alignment.md)
and the [review](../reviews/2026-11-11-review-ui-ux.md).

## 2026-11-12 — test: retain UI review regressions

**Purpose:** Selectively retain the review branch's UI checks after the feature-folder migration.
**Change:** Tests exercise long TextButton wrapping and enabled presses, SharingCheckbox
checked state and semantic icon styling through the shared CheckboxBox, and
SharingSettings card padding/radius with native-glass and reduced-transparency
fallback props through the real GlassSurface. They use current stores and theme
tokens without restoring obsolete components or copy catalogs. Native appearance
remains unverified. The Sighting detail permission placement is documented in the
[history note](2026-10-26-feat-reports-history-map.md).

## 2026-11-18 — rebase

**Purpose:** Rebase the organization landing work onto current main without losing the newer camera and upload safeguards.
**Change:** Preserve the organization query provider, both storage ADR amendments, paired-file cleanup checks, and persisted settings migration coverage. Main's removal of the pinch-zoom setting remains in effect. Move the JPEG/DNG manifest validation and JPEG-only projection checks into the current Firestore API emulator suite instead of retaining the obsolete API fixture suite.

**Verification:** The independently resolved endpoint passed type checking, lint (three existing import-order warnings), 137 app suites / 621 tests, the Functions build and 8 unit suites / 66 tests, 3 rules suites / 25 tests, and the current API emulator suite / 22 tests. The other three organization emulator suites passed before the test-only port. Native module sources match main; no device test drive was performed. The rebased history must match this verified endpoint before publication.

## 2026-11-23 — rebase

**Purpose:** Rebase onto main after #480–#490.
**Change:** Main's GCS-ledger revocation fix and its emulator case are dropped: the Firestore store replaced that ledger. Main's upload-quota rules test stays. Main's new functions lint passes: the leave saga reads its saved choice through `validateGrant`, not non-null assertions.

## 2026-11-23 — refactor: gate Organizations high; PostHog overrides the build flag

**Purpose:** Main must merge with Organizations off. Without analytics consent, PostHog must not be asked; the build flag is the default.
**Change:**

| Build flag | Data + analytics consent | Organizations               |
| ---------- | ------------------------ | --------------------------- |
| off        | no                       | off, no request             |
| on         | no                       | on, no request              |
| any        | yes                      | PostHog rollout, either way |

With consent, an unusable PostHog answer (error, bad body, no configuration, offline with no fresh cache) falls back to the build flag. A fresh cached answer, on or off, stands in offline.

- `PinInteractions` comes only from PostHog, so it needs consent and the `Organizations` rollout.
- Gates read the evaluated flag (`useOrganizationsEnabled`): root Stack (`Stack.Protected`), Settings, Sighting detail, Create.
- `OrganizationsRuntime` always mounts. It re-evaluates on a consent change. Off, it syncs only when items are pending, so revocations still go out.
- Leaf components keep their runtime checks.
- Supersedes the #484 note's "reads a PostHog flag without consent". Previously build on forced Organizations on, and off fell back to an unconsented PostHog request.

**Tests:**

- `organizationsFlag.test.ts`: build × consent × rollout table; unusable answer and offline fall back correctly.
- `OrganizationsRuntime.test.tsx`: off sends nothing; off still delivers a revocation; granting consent lets the rollout override the build flag.
- `SettingsScreen.saveScope.test.tsx`: the Settings entry follows build × consent × rollout.
- `CreateScreen.organizationsGate.test.tsx`: the Create sharing card follows build × consent × rollout, and needs a photo.
- `__tests__/RootLayout.organizations.test.tsx`: the real root layout opens `/organizations` only while on, and leaves it when turned off.

**Verification:** typecheck, lint (0 errors), 139 suites / 660 tests. No device drive.

## 2026-11-24 — refactor: Organizations flags through the PostHog SDK (DUP-10)

**Purpose:** Audit DUP-10 (decision: use the PostHog SDK). The hand-rolled `/flags` client, its 24 h AsyncStorage cache and its own install id duplicated the SDK already mounted after consent.
**Change:**

- `AnalyticsBridge` registers the mounted SDK as the flag client (`shared/analytics/featureFlags.ts`, a Zustand store); unmount clears it. Reads use `getFeatureFlagResult(key, { sendEvent: false })`: no `$feature_flag_called` event.
- `refresh()` asks `flagClient()`, gated by `analyticsAllowed()` (the capture gate, now exported; was a second copy). No client → build flag. The SDK's stored evaluation stands in until `reloadFeatureFlagsAsync` answers, so a known rollout holds offline. No evaluation for `Organizations` → build flag.
- `OrganizationsRuntime` also re-evaluates when the client mounts or unmounts.
- Behavior shifts, accepted with the decision: the rollout now needs a release-candidate build (the SDK mounts only there); the request uses the SDK's distinct id (identified after sign-in) and its GeoIP default; persistence is the SDK's. Old keys `organizations-flag-v1` and `organizations-flag-installation` are no longer read.

**Tests:** `organizationsFlag.test.ts` now drives the real SDK through MSW (`src/test-utils/posthogFlags.ts`): build × consent table, a stale client after revoked consent, concurrent refresh, offline hold, no capture event, parent/child flags, missing evaluation. The Settings, Create and Runtime tests mount the same SDK.

See also [2026-11-24-fix-audit-duplication.md](2026-11-24-fix-audit-duplication.md).

## 2026-11-30 — fix (sharing Settings shortcut)

**Purpose:** NAV-1 found that Configure Fields opened the Settings hub even though sharing controls moved to Privacy and Data.
**Change:** the Submission sharing shortcut opens `/settings/privacy` directly. See [Settings](2026-11-30-reorg-settings.md).

## 2026-12-04 — extension

**Purpose:** With every feature gate open for the online emulator build, a
PostHog rollout must not close Organizations.
**Change:** With `FEATURE_FLAGS.allFeaturesOpen`, `useOrganizationsFlag` does
not ask PostHog, and Organizations and pin interactions stay on. A new case in
`organizationsFlag.test.ts` sends an off rollout and checks both stay on. The
switch: [2026-11-21-issue-484-feature-flags.md](2026-11-21-issue-484-feature-flags.md).

## 2026-12-03 — extension: mocked Organizations API for development builds (#548)

**Purpose:** A development build had no Organizations API, so every request failed with 503 and no Organizations screen could be seen on a device.
**Change:**

- `lib/organizationsMock.ts` answers every action at the `fetch` boundary. `organizationRequest` sends through it when `__DEV__` and `EXPO_PUBLIC_ORGANIZATIONS_MOCK=true`; the token, timeout, account checks and status mapping still run. Like the real function, it answers 401 without a Bearer token.
- Data comes from `config/organizations-mock/default.json`, bundled by Metro, so an edit and a reload change it without a native rebuild. `failures` maps an action to an HTTP status; `latencyMs` delays each reply.
- Ledger writes reuse `mutateLedger` from `functions/src/organizations/ledger.ts`. Leaving, comments and reactions keep simple in-memory state. Membership, coverage and roster rules are not checked.
- Setup steps: [test-driving.md](../agents/test-driving.md#organizations-with-a-mocked-api).

**Tests:** `lib/__tests__/organizationsMock.test.ts`:

- With `__DEV__` false and the mock switch on, a request without an API URL fails with 503, and one with a URL reaches the network. Removing the `__DEV__` check fails this test.
- A development build answers the catalog from the scenario file; a grant then a revoke show in the next `list`.
- A status set under `failures` reaches the app as an `OrganizationSyncError` with that status.

**Verification:** typecheck, lint, organizations Jest suites. No device drive: the screens showing mock data on a device is unverified.

## 2026-12-03 — extension: named mock scenarios and an emulator seed (#548)

**Purpose:** One mock file could show only one state. Developers also needed the real Organizations API, with its rules, over known data in the Firebase emulators.
**Change:**

- In-app mock: `EXPO_PUBLIC_ORGANIZATIONS_MOCK=<name>` picks a JSON scenario in `config/organizations-mock/` (`default`, `new-member`, `service-down`); `true` means `default`. `config/organizationsMockScenarios.ts` imports each file statically, because Metro bundles only static imports. `"extends"` inherits another scenario; each top-level key replaces the inherited value whole. An unknown name throws, naming the registry.
- Emulator seed: `functions/src/organizations/emulator-seed/seed.ts` writes a scenario through the real service and store code (`writeCatalog`, invites, joins and moderation, `updateLedger` with `makePermission`, comments, reactions). Accounts get uid `seed-{key}`. It is compiled into `functions/lib` but not exported from `index.ts`, so it is never deployed.
- `npm run organizations:seed -- [NAME|FILE]` (`scripts/seed-organizations-emulator.mjs`) refuses non-loopback hosts, builds Functions, loads the scenario, clears the Firestore and Auth emulators, deletes `submissions/seed-*`, then seeds. A bad name fails before anything is cleared.
- Findings: the catalog validator refuses a ring spanning -180..180, and the server refuses a Sighting with no cats, so the seed defaults to one cat. The Functions emulator reads bucket `PROJECT.appspot.com` for a `demo-` project.
- Setup steps: [test-driving.md](../agents/test-driving.md#organizations-with-a-mocked-api).

**Tests:**

- `lib/__tests__/organizationsMock.test.ts`: selection by name, an unknown name, and every JSON file registered and resolving.
- `functions/src/organizations/emulator-tests/seed.emulator.test.ts` (emulator lane): each scenario file seeds, and its accounts, memberships, active shares, comments and reactions read back as declared. It erases only `seed-*` accounts.

**Verification:** organizations emulator lane (67 tests) passed. `npm run organizations:seed` ran against emulators for `new-member`, then `default` over it. Earlier, the real `organizationsApi` in the Functions emulator served seeded memberships, the ledger, shared Sightings, the roster, comments, reactions and a shared photo. No device drive.

## 2026-12-04 — extension: joining through the in-app mock (#548)

**Purpose:** In the mock, `joinOrganization` returned the membership list unchanged, so the join flow could not be tried without the emulators (PR #550 review question).
**Change:**

- A scenario's `invites` maps an invite code to the membership card a join adds. Like the server, the mock trims the code, refuses a malformed one with 400 and an unknown one with 404, keeps an active or pending membership as it is, refuses a join while leaving with 409, and otherwise adds a pending membership.
- `default` has one code per organization; `new-member` inherits them.
- Earlier on this date, pin writes in the mock became idempotent: a repeated reaction or a comment retried with the same `mutationId` counts once.

**Tests:** `lib/__tests__/organizationsMock.test.ts`: in `new-member`, a code adds one pending membership, a repeat leaves it, and bad codes fail with 404 and 400.

**Verification:** organizations Jest suites (64 tests), typecheck and lint passed. No device drive.

## 2026-12-12 — refactor: Organizations is its own tab

**Purpose:** Organizations is a main area of the app, not a setting; the owner asked for its own tab.
**Change:** The routes moved from `app/organizations/` to `app/(home-tabs)/organizations/`, with the tab's own Stack in `_layout.tsx`. The Stack's `Stack.Protected` guards every route while the feature is off, and the tab trigger is `hidden`. The URLs stay `/organizations/...`. The Account page's Organizations card and its "Manage Memberships" copy are gone. The tab icon is Phosphor `users-three` (SF Symbol `person.3`); the Android drawable is written at prebuild, so it needs a new build. See [UI spacing and alignment](2026-10-28-ui-component-spacing-alignment.md).
