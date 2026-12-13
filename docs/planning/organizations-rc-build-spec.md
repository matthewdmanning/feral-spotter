# Organizations: release-candidate build spec

**Stage:** concept. Nothing here is built or deployed.
**Concept:** [organizations.md](organizations.md). **Behavior:** [organization-membership-and-sharing.md](organization-membership-and-sharing.md). **Data:** [ADR-0008](../adr/0008-firestore-for-organizations.md).

## Scope

- In: a release-candidate (RC) build of Organizations, including pin interactions.
- The RC is a standalone install. It always runs away from the dev machine.
- The RC has one user, the owner. No one else sees the data. So the RC needs no data protection, retention or erasure rules. Those start at Live.
- Out: the control surface. That means invites, approvals, removals and catalog publishing for operators.
- Out: live provisioning and deployment. The owner decides when. The owner also decides Cloud Run access.
- Out: the live verification list. It does not apply to the RC.

## Backends

|           | Backend (RC)                                                      | Final test                                   | Backend (Live)                          |
| --------- | ----------------------------------------------------------------- | -------------------------------------------- | --------------------------------------- |
| Firestore | None. An in-app mock answers.                                     | Emulator                                     | Native database in the Firebase project |
| API       | The mock replaces `organizationRequest`                           | `organizationsApi` in the Functions emulator | Deployed `organizationsApi`             |
| Auth      | Live Firebase Auth, as for any build. The mock needs no ID token. | Auth emulator                                | Live Firebase Auth                      |
| Data      | Three mock organizations (below)                                  | Same three, published by script              | Real catalog, published by operators    |
| Stage     | Build now                                                         | Before Live                                  | Deferred                                |

## Backend (RC): in-app mock

- The mock sits at the `organizationRequest` seam, before the URL check. It needs no URL, no emulator flag and no tether.
- It answers the same actions as the server: catalog, list, memberships, shared Sightings, pin interactions, grant and revoke.
- It keeps its state on the device. One user makes it small. It enforces no authorization.
- A build flag turns it on. Proposal: `EXPO_PUBLIC_ORGANIZATIONS_MOCK=true`. The flag follows the `AUTH_MOCK` and `UPLOADS_MOCK` pattern.
- The mock does not run the server code. The final test covers that.

## RC build configuration

| Variable                         | RC value                        | Source                                         |
| -------------------------------- | ------------------------------- | ---------------------------------------------- |
| `EXPO_PUBLIC_ORGANIZATIONS`      | `true`                          | GitHub `development` environment (already set) |
| `EXPO_PUBLIC_ORGANIZATIONS_MOCK` | `true`                          | Build config (to build)                        |
| Pin interactions                 | On. See "Pin interactions".     | Build flag (to build)                          |
| Membership states                | See "Mock organizations".       | Build config (to build)                        |
| Undo window                      | 60 seconds. See "Undo unshare". | Config value (to build)                        |

`EXPO_PUBLIC_ORGANIZATIONS_API_URL` is not set in the RC.

## Mock organizations

Catalog version `dev-v1`. All three are active. Coordinates are `[longitude, latitude]` in the catalog file. The coverage boxes cover the geometry cases in the domain rules.

| Id           | Name              | Coverage (N lat, W lon)                                               | Tests                                         | Membership state |
| ------------ | ----------------- | --------------------------------------------------------------------- | --------------------------------------------- | ---------------- |
| `dev-harbor` | Harbor Cat Rescue | 40.00–40.20, 100.20–100.00                                            | One simple area                               | Joined           |
| `dev-ridge`  | Ridge Ecology Lab | 40.10–40.30, 100.10–99.90                                             | Overlaps Harbor in 40.10–40.20, 100.10–100.00 | Pending          |
| `dev-valley` | Valley Volunteers | 40.40–40.60, 100.20–100.00, with a hole at 40.45–40.55, 100.15–100.05 | A hole inside the area                        | Not joined       |

- Config sets each state. The app user does nothing to reach it. Proposal: `EXPO_PUBLIC_ORGANIZATIONS_MOCK_STATES=dev-harbor=joined,dev-ridge=pending,dev-valley=none`.
- The mock returns the configured state. Join and leave are not exercised in the RC.
- The joined organization needs data to look at. The mock seeds a few fictional members, Pins and comments in `dev-harbor`.
- Set a Sighting location with the Map picker. No device GPS is needed.

## Pin interactions

- The RC ships them on.
- Today `PinInteractions` comes only from PostHog. PostHog needs consent and a release-candidate build. A local RC build may not meet either.
- Build: add a `FEATURE_FLAGS.pinInteractions` build flag. It follows the `organizations` pattern. The build flag is the default. A PostHog answer overrides it with consent.
- Pin interactions stay off when Organizations is off.

## Undo unshare

- After a user unshares a Pin, an Undo is available for a set time. Default 60 seconds. Config sets the value.
- Undo restores the Share, its interactions and its comments.
- After the window, the 30-day archive applies. A new Share does not restore archived interactions.
- RC: the mock supports it.
- Live: the server needs a new operation. Today a revoked Share records a tombstone so that a stale grant cannot restore access. Undo is the one deliberate exception.

## Pin interaction retention (Live)

Not built. The RC has one user, so it does not need this.

- Rule: when a Share of a Pin ends, its interactions are hidden from members. They are kept 30 days for review of Terms of Service violations. Then they are deleted.
- A Share ends when the sharer revokes it, leaves the Organization, or is removed.
- A member who leaves keeps their comments on other people's Pins. Their name is hidden. Account erasure is unchanged. It keeps comments with the author redacted (`redactErasedAuthor`, LOGIC-6).
- Firestore TTL fits. Set an expiry date on each archived interaction. A TTL policy on `pinComments` and `pinReactions` deletes the expired ones. Deletion is typically within 24 hours of the expiry date. An expired document stays visible to queries until it is deleted. The app must hide archived documents.
- Organization-wide revocation is filed as issue #541. It is part of a larger change on another branch.
- Reading the archive is operator work. It is out of scope.
- The code has `applyAuthorExit` and `removeAuthorInteractions`. They delete the interactions of a leaving member. That is not this rule. Nothing calls them.

## Final test (emulators)

The emulators test the real server code before Live. They do not serve the RC.

- **Tether:** The phone reaches the emulators only through `adb reverse`, on ports 9099, 9199 and 5001. Firestore is server-only, so the phone never calls port 8080.
- **Suite-wide flag:** `EXPO_PUBLIC_USE_FIREBASE_EMULATOR` moves Auth and Storage to the emulators too. Sign in with an emulator account.
- **URL:** Set `EXPO_PUBLIC_ORGANIZATIONS_API_URL=http://localhost:5001/<project>/us-central1/organizationsApi`. The client reads only this variable. Unset gives a 503. Add a row for it to `docs/agents/backend.md`.
- **Build time:** The flag, the URL and the cleartext network config are set when the app is built. Build this test app on the dev machine.
- **Port 8080:** A `java` process has held port 8080 since 2026-11-27. It is likely an old emulator. Stop it before `npm run emulators`.

## Java

Use JDK 25 for everything except Gradle.

| Tool               | JDK                                                                                       | Source                                     |
| ------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------ |
| Firebase emulators | 25. They need 21 or later. Set `JAVA_HOME` or `RULES_TEST_JAVA_HOME` for that shell only. | `docs/agents/builds.md`                    |
| Android Gradle     | 17. Do not use 25.                                                                        | Repo note in `~/.gradle/gradle.properties` |

- The Gradle pin is a "do not". The repo records that JDK 22 and later break the prefab and CMake configure step. Java 25 prints a warning on stderr, and the Android Gradle plugin treats it as fatal.
- Android Gradle plugin 8.x needs JDK 17 to run Gradle. The docs give a minimum, not a maximum. Source: Android Developers, "Java versions in Android builds" (Context7).
- CameraX 1.7.0 and later compile to Java 11 bytecode. The app's `targetCompatibility` must be 11 or higher. The repo uses CameraX 1.7.0. Source: CameraX architecture page (Web search).
- Unverified: `modules/native-identification-camera/android/build.gradle` sets no `compileOptions`. The level it inherits is not checked.
- Google Play has no Java or JDK requirement. It sets a target API level only. API 36 is required for new apps and updates from 2026-08-31, per the Play help page. Source: Web search.

## Operator scripts

Checked on 2026-11-29 against a throwaway Firestore emulator (`demo-` project, port 8099). No live project was touched. They matter for the final test, not for the RC.

| Script                                                      | Result                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `publish-organization-catalog.mjs`                          | Works. It published the three organizations. A second run also succeeded.                          |
| `organization-membership.mjs invite`                        | Works. It printed an invite code for `dev-harbor`.                                                 |
| `organization-membership.mjs invite` (unknown organization) | Fails with an uncaught error.                                                                      |
| `organization-membership.mjs approve` (unknown member)      | Fails with an uncaught error.                                                                      |
| `approve`, `reject`, `remove` for a real member             | Unverified. A member must join through the API first. That needs the Auth and Functions emulators. |

- Neither script has emulator code. The Admin SDK reads `FIRESTORE_EMULATOR_HOST` itself. `firebase emulators:exec` sets it.
- `organization-membership.mjs` also needs `FIREBASE_PROJECT_ID` and `GCS_BUCKET_NAME`. Use `demo-` values on the emulator.
- Both load `functions/lib`. Run `npm --prefix functions run build` first.
- Join needs a profile name on the Auth account. The server reads it from Auth.

## Live (deferred)

Start when the owner decides.

1. Provision Firestore. Grant `roles/datastore.user` to the Functions service account.
2. Deploy `firestore.rules`, `firestore.indexes.json` and `organizationsApi`.
3. Set Cloud Run access. The owner decides.
4. Publish the real catalog. Set `EXPO_PUBLIC_ORGANIZATIONS_API_URL` as a GitHub `production` variable. Wire it in `release.yml`. Turn the mock off.
5. Run the verification list in the behavior spec.
6. Build the undo operation and pin interaction retention. Add the TTL policies.
