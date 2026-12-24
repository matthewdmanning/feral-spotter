# Consent records (ADR-0009)

**Scope:** feature + fix
**Issues/spec:** ADR-0009; owner decisions 2026-11-25 (before Beta; minimal record, three years)
**Date:** 2026-11-25
**Branch/PR:** `claude/posthog-logging-best-practices-mhw8jo`

## Scope

**In scope:**

- [x] Fix: a second account no longer inherits the first account's analytics and email choices.
- [x] Server records of every consent choice; current choices restored on sign-in.
- [x] Erasure shrinks records to a three-year pseudonymous tombstone (Firestore TTL).

**Out of scope / not addressed:**

- In-app account deletion entry point (open item in the nutrition labels doc).
- Legal review of the retention period.
- Restoring the disclosure on a new device: OS permissions must be granted there anyway.

## Intent

**Purpose:** prove consent (GDPR Art. 7(1)), stop cross-account consent leaks, and stop re-asking returning users.

## Design decisions and reasoning

### Scope per kind

- **Decision:** the disclosure stays device-scoped; analytics and email choices are bound to `choicesUid`.
- **Reason:** the disclosure precedes sign-in (`useEntryGate`), so it has no account. The later choices do.
- **Affected journey/state:** sign-out then another sign-in; reinstall; upgrade.

### Restore before routing

- **Decision:** `useAuthAttempt` awaits `syncAccountConsent` (bind, restore, then send) before `nextConsentRoute()`, with a 4 s cap (`RESTORE_TIMEOUT_MS`).
- **Reason:** routing first would show the analytics screen to a user whose answer is about to arrive. Offline, the user is asked; the new answer becomes a newer record.

### Upgrade

- **Decision:** persist version 1. Saved v0 answers get `choicesUid = LEGACY_CHOICES_UID`; the first account bound adopts them and records them. A signed-out device clears them.
- **Reason:** an upgrade must not re-ask its signed-in user.

### Queue

- **Decision:** `pendingRecords` (cap 50) is sent in order, one at a time, stopping at the first failure. 400 drops the record; 410 (erased account) drops all. Another account's unsent records are dropped on rebind.
- **Reason:** order keeps history truthful; the server also refuses to let an older choice replace a newer current one.

## What shipped

- `functions/src/consent/consentRecords.ts` — validation, handler, tombstone rules.
- `functions/src/consent/firestoreConsentDb.ts` — Firestore adapter.
- `functions/src/index.ts` — `consentRecords` function; erasure port wired.
- `functions/src/erasure/eraseAccount.ts` — `consents.retire` before the Auth user.
- `firestore.indexes.json` — TTL on `consentTombstones.expireAt`.
- `src/shared/consent/useConsentStore.ts` — `acceptedAt`, `choicesUid`, `pendingRecords`, `bindChoicesTo`, `restoreChoices`, migration.
- `src/features/auth/lib/accountConsent.ts`, `src/features/auth/components/AccountConsentRuntime.tsx` — client sync; mounted in `AppProviders`.
- `src/features/auth/hooks/useAuthAttempt.ts` — awaits sync before routing.
- `EXPO_PUBLIC_CONSENT_RECORDS_URL` — `constants.ts`, release workflow, backend and builds guides.

## Tests

| Test file                                                                  | What it verifies                                                                                                                           |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/features/auth/lib/__tests__/accountConsent.test.ts`                   | No inheritance across accounts; restore skips the screens; ordered resend after an outage; 410 drops the queue; v0 upgrade adopts choices. |
| `functions/src/consent/__tests__/consentRecords.test.ts`                   | Token uid only; malformed choices refused; auth refusals; erased account gets 410; tombstone minimal, three years; retry merges once.      |
| `functions/src/consent/emulator-tests/firestoreConsentDb.emulator.test.ts` | Late older choice stays history; erasure leaves only the tombstone with a TTL Timestamp.                                                   |
| `functions/src/__tests__/eraseAccount.test.ts`                             | Consent retirement runs before the Auth user is deleted; its failure keeps the account.                                                    |

Mutation check: removing the choice reset in `bindChoicesTo` fails the inheritance test.

**Not tested:**

- `AccountConsentRuntime` effects: glue over tested functions.
- Live Functions deploy and TTL activation.

## Verification status

**Run and passing:**

- [x] Type checking: `npm run typecheck`; `npx tsc --noEmit -p functions`
- [x] App tests: `npx jest`
- [x] Functions tests: `npm test --prefix functions`
- [x] Emulator: `npx firebase emulators:exec --project demo-consent --only firestore "cd functions && npx jest -c jest.emulator.config.js src/consent --runInBand"`
- [x] Lint and format on changed files

**Unverified:**

- No device drive; no deployed function.

## Follow-ups and known limitations

- [ ] Deploy `consentRecords` and `firestore.indexes.json`; set the GitHub variable `EXPO_PUBLIC_CONSENT_RECORDS_URL`.
- [ ] Counsel to confirm three-year retention.
- Same-device users who share an account see each other's choices by design: choices are per account.

## 2026-11-25 — PR review fixes

**Purpose:** Keep consent reads and writes scoped to the active account through session restoration, request retries and erasure.

**Change:** Entry routes await a shared, bounded restore. Consent requests check the account around token retrieval, and acknowledgements remove the specific queued record. The server deduplicates retried events, checks the erasure marker in the append transaction and gives each retained event its own TTL document. Deploy both consent TTL policies. [PostHog review fixes](2026-11-25-posthog-logging-best-practices.md#2026-11-25--pr-review-fixes)

## 2026-11-25 — fix (owner review of 1d1647b)

**Purpose:** Consent could follow the wrong owner or the wrong clock: legacy choices adopted by whoever signed in, a cached grant surviving a revocation elsewhere, device time ordering current choices, and a stalled request blocking the queue.
**Change:** Server orders current choices by a revision it controls; a revocation always wins and a grant replaces one only if its device had seen it (`nextCurrentChoice`, `basedOnRevision`); POST answers the new revision. Persisted store v2 drops ownerless legacy choices and keeps the disclosure. Every session refreshes choices; analytics waits for that (`verifiedUid`, `analyticsAcceptedFor`). Requests have a 10 s deadline; failed sends and refreshes retry with backoff. Tests: `accountConsent.test.ts` (upgrade, revocation elsewhere, revision, stalled and transient failures), `consentRecords.test.ts` (`nextCurrentChoice`), emulator clock-skew case. Mutations: no server override, no deadline.

## 2026-12-02 — extension

**Purpose** Record the versioned device permission history visible to the app.

**Change** Disclosure v3 explains the account-linked history. The client
records camera, foreground location, photo library and gallery-save requests
and observations. It checks on sign-in, foreground entry and ordinary
permission checks. Events include the disclosure version, native status or
request result, platform, app version, observation time, and a random
installation identifier scoped to the account. The existing consent endpoint
adds the server receipt time and appends these events without changing the
account's current consent snapshot. Pending device observations stay scoped
to their owner across sign-out. Account erasure removes device observations
along with the active consent records. Device observations are excluded from
the retained consent proof.

The history starts with the first observed status. It can record a changed
status after returning from system Settings. The OS exposes the current
status, so transitions that occur and reverse between observations are
unavailable. An OS prompt before sign-in has no account owner. The first
signed-in observation establishes the baseline. The recorded version
identifies the Feral Spotter disclosure. System prompt wording is controlled
by the OS.

## 2026-12-02 — review fixes

**Purpose** Close the branch review's findings on device permission history.

**Change** The status grammar is one pair of word lists in
`consentRecords.ts` and `permissionHistory.ts`, built with
`permissionStatus()` and compared by a test, so a new library value fails
typecheck instead of being refused and dropped. `recordCameraRequest` is the
one writer for the camera gate and both camera screens. The observation read
moved to `observeDevicePermissions.ts`, and its foreground effect to
`DevicePermissionRuntime`, which removes an import cycle and an `auth` to
`permissions` import. Account deletion already resets the consent store;
`wipeDeviceData.test.ts` now pins that for the device permission history.
ADR-0009 has an amendment.

## 2026-12-03 — baseline after accepting the current disclosure

**Change** `DevicePermissionRuntime` depends on acceptance of the current
disclosure version, not on `accepted` alone. A signed-in user with a cached v2
acceptance records nothing until accepting v3, and the first reading now runs
at that moment. Test: `DevicePermissionRuntime.test.tsx`.

## 2026-12-10 — test: current-disclosure permission baseline

**Purpose:** Verify that accepting the current disclosure queues a versioned device permission baseline for the signed-in account.

**Change:** `DevicePermissionRuntime.test.tsx` now drives the runtime effect through the real location permission adapter and asserts the queued baseline in the consent store. The observer substitute delegates to that adapter because the Jest runner does not execute its dynamic imports.

## 2026-12-23 — fix: saved analytics choice asked again on sign-in (#599)

**Purpose:** Sign-in waited 4 s for the saved choices, and a failed first read ended the wait at once. Either way the analytics question showed, and stayed even when the answer arrived.
**Change:** `RESTORE_TIMEOUT_MS` equals the request deadline (10 s). The analytics step closes itself when the saved choice lands. `.env.example` lists `EXPO_PUBLIC_CONSENT_RECORDS_URL`. Test: `flow.restoreAnalyticsChoice.model.test.tsx`. The test-drive failure is not confirmed fixed: check that the dev build had the URL and that the dev project runs the function.

## 2026-12-23 — extension: Tutorial status on the account (#600)

**Purpose:** A reinstall showed the Box Annotation Tutorial again.
**Change:** `consentRecords/{uid}.tutorialStatus` (`skipped` or `completed`), saved by `POST { tutorialStatus }` and returned by GET; not a consent choice (no event, no revision). The store moved to `shared/hooks/useTutorialStore.ts` and records which account is owed the status; a signed-in choice is sent after the consent records and retried like them. A function without this change answers 400, and the status stays owed. A status chosen before this change is not uploaded. Erasure removes it with the record; Download My Data includes it. Tests: `flow.tutorialStatusAccount.model.test.ts`, `consentRecords.test.ts`. Deploy `consentRecords`; no rules or index change.
