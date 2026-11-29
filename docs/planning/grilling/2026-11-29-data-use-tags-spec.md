# Spec: data use tags and per-purpose consent

Status: proposed design, not built. Decision record: [ADR-0010](../../adr/0010-data-use-tags.md).

Scope: how Submission data may be used by the app creator and by non-commercial third parties. Commercial recipients are out of scope and blocked by the catalog validator.

## Goals

1. Purposes are configuration, not code. Adding a use case means publishing a catalog entry, like a terms-of-service change.
2. New users see every optional purpose at once, each with its own checkbox.
3. Existing users see only purposes that are new or materially changed.
4. Every stored copy of Submission data carries a tag naming its permitted purposes.
5. Revoking consent downgrades every tag and every copy. Enforcement denies at once; cleanup follows.
6. Every use is provable: which consent, which catalog version, which agreement.

## Non-goals

- Commercial sharing, sale or advertising use.
- Analytics and email consent mechanics. They stay as ADR-0009 kinds; they are not Submission data.
- Per-Submission organization grants. They stay as built; this design wraps them (see "Organizations").

## Vocabulary

Proposed terms. Add them to [domain.md](../../agents/domain.md) when ADR-0010 is accepted.

| Term                       | Meaning                                                                                            | Avoid                 |
| -------------------------- | -------------------------------------------------------------------------------------------------- | --------------------- |
| **Data use purpose**       | One consentable use: recipient, use, data classes, retention. A catalog entry with an id.          | scope, permission     |
| **Data use catalog**       | Server-published, versioned list of purposes and recipients.                                       | config, policy file   |
| **Recipient**              | `creator`, or a named non-commercial party bound by a Data sharing agreement.                      | partner, vendor       |
| **Data sharing agreement** | Signed terms with one recipient: purposes, data classes, deletion deadline, no onward transfer.    | DSA (in UI copy), MOU |
| **Data use tag**           | Server record on one Submission: per purpose, granted or revoked, with the consent that justifies. | label, flag           |
| **Derivative**             | Any copy or product of a Submission: backup crop, organization share, export row, dataset entry.   | artifact, replica     |
| **Downgrade**              | Removing a purpose from a tag and its Derivatives. Only a new consent adds one back.               | expire, unshare       |
| **Purpose epoch**          | Per account and purpose counter, raised by each revocation. Stale tags fail closed.                | version               |

## 1. Data use catalog

Published like the organization catalog (`scripts/publish-organization-catalog.mjs` pattern). Firestore, server-only (ADR-0008):

- `dataUseCatalog/current`: pointer to the live version.
- `dataUseCatalog/versions/{n}`: immutable. Never edited after publish.

```ts
interface DataUseCatalog {
  catalogVersion: number
  purposes: DataUsePurpose[]
  recipients: Recipient[]
}

interface DataUsePurpose {
  id: string // `<recipientScope>.<use>`, e.g. 'creator.research'
  version: number // bump on any material change
  minAcceptedVersion: number // grants below this no longer count
  recipient: 'creator' | `recipient:${string}`
  required: boolean // true only for app.service
  dataClasses: DataClass[] // what leaves the Submission
  projection: ProjectionId // minimization applied on every read
  retentionDays: number | null // null: until revoked or erased
  revocationLimits: 'full' | 'excludes_aggregates' | 'excludes_trained_models'
  copyKey: string // key into consentDisclosure.json; text never in the catalog
}

type DataClass =
  | 'photos'
  | 'cats'
  | 'time'
  | 'location.general'
  | 'location.precise'
  | 'contact'

interface Recipient {
  id: string
  name: string
  class: 'noncommercial' // the only allowed value
  agreementId: string
  agreementVersion: number
  allowedPurposes: string[]
  deletionDeadlineDays: number // agreement clause; default 30
  active: boolean
}
```

Validator, run at publish and at function start:

- Reject any recipient whose class is not `noncommercial`. Reject any id starting `commercial.`.
- Exactly one `required` purpose: `app.service`.
- A purpose naming a recipient must appear in that recipient's `allowedPurposes`.
- `version` never decreases. A dropped purpose stays in later versions as `retired: true`, so old tags still resolve.
- `copyKey` must exist in the bundled copy file. Copy changes need an app release; this keeps text reviewed and translatable.

Material change, which bumps `version`: a new data class, a new recipient, a new use, longer retention, or weaker revocation limits. Wording fixes do not bump it.

### Starting catalog

| Purpose            | Recipient                    | Data classes                         | Projection                               |
| ------------------ | ---------------------------- | ------------------------------------ | ---------------------------------------- |
| `app.service`      | creator                      | all                                  | none; runs the app                       |
| `creator.research` | creator                      | photos, cats, time, location.precise | pseudonymous owner                       |
| `partner.research` | named non-commercial parties | photos, cats, time, location.general | 1 km grid, no contact, per-recipient ids |
| `partner.rescue`   | organizations (built)        | per-Submission fields                | existing `sharedSighting()`              |

`app.service` is today's `data_collection` disclosure (`CONSENT_VERSION` 2). It is not a checkbox. Withdrawing it is Delete My Data.

## 2. Consent prompt

All copy lives in `src/features/permissions/copy/consentDisclosure.json` under each `copyKey`. Per [ui-ux-standards.md](../../agents/ui-ux-standards.md): state what is shared, with whom, and the limits of revocation. Do not narrate controls.

### New users

One screen after the `app.service` disclosure, in the existing consent chain (`continueConsentChain`):

- One row per optional, non-retired purpose. Title, recipient, data classes, revocation limits.
- Every checkbox starts unticked. Pre-ticked boxes are not valid consent (CJEU C-673/17, Planet49).
- One **Continue** button. No "Accept all" unless a "Decline all" of equal prominence sits beside it.
- Declining any optional purpose never blocks a feature (EDPB 05/2020, Apple 5.1.1).
- Each row sends one ADR-0009 choice: kind `purpose:<id>`, `granted`, `purposeVersion`, `catalogVersion`.

### Catalog change (terms-of-service pattern)

The app reads `dataUseCatalog/current` with consent records at session start (same request, same wait as ADR-0009).

- **Required purpose changed** (`app.service` version > accepted): gate as today's `CONSENT_VERSION` bump does.
- **Optional purpose new, or granted below `minAcceptedVersion`**: a "New data choices" sheet lists only those purposes. Not blocking.
- **Not now** leaves the purpose unanswered, which counts as not granted. One reminder after 30 days. After that, Settings only.
- An old grant above `minAcceptedVersion` but below `version` still counts at its old scope. The sheet asks to extend it.
- Purpose retired: tags downgrade as on revocation. No prompt.

### Settings → Data permissions

- One switch per purpose, same facts as the prompt. Revoking is one tap, as easy as granting (GDPR Art. 7(3)).
- Shows status: granted, not granted, changed since you agreed.
- Granting offers **Include my earlier Sightings**, unticked. Unticked, the grant covers Sightings submitted from now on.

## 3. Data use tags

Server-written only. Clients never write a tag.

### Records

`dataUseAccounts/{uidKey}`:

```ts
{
  purposeEpochs: Record<PurposeId, number> // raised by each revocation
  processedEpochs: Record<PurposeId, number> // raised when its downgrade job finishes
  erasing?: true
}
```

`dataUseTags/{uidKey}/submissions/{submissionId}`:

```ts
{
  submissionId: string
  catalogVersion: number // catalog live when first tagged
  purposes: Record<
    PurposeId,
    {
      state: 'granted' | 'revoked'
      purposeVersion: number
      consentRevision: number // ADR-0009 revision that justified this state
      epoch: number // purposeEpochs[p] when written
      since: Timestamp
    }
  >
}
```

A purpose absent from `purposes` means not granted. `app.service` is implied for every tagged Submission.

### Stamping at ingest

A Storage finalize trigger on `metadata.json` (the `backupSubmission` pattern) creates the tag in one transaction:

1. Read the account's consent snapshot and `dataUseAccounts` doc.
2. For each granted purpose, write `granted` with the current revision and epoch.
3. Untagged Submissions allow `app.service` only. Every other use fails closed until the tag exists.

Server time decides which grants apply, never device time (ADR-0009).

### Derivatives

Every Derivative is registered before it is created, in `dataUseLineage/{derivativeId}`:

```ts
{
  ownerKey: string
  submissionId: string
  purpose: PurposeId
  recipientId: string // 'creator' or a Recipient id
  location: string // bucket/path or Firestore path
  epoch: number // purposeEpochs[purpose] at creation
  state: 'live' | 'withdrawn' | 'deleted' | 'deletion_requested' | 'deletion_confirmed'
  irreversible?: 'aggregate' | 'trained_model'
}
```

Indexed by `(ownerKey, purpose, state)` for fan-out. Storage Derivatives also carry custom metadata `dataUsePurpose` and `dataUseLineage`, so a bucket sweep can audit orphans.

Registered Derivatives today: `submission-backups/` crops (`app.service`), organization `Permission.data` copies (`partner.rescue`). Future: research exports and training manifests.

## 4. Enforcement

One function guards every use. No consumer reads Submission data for a purpose without it.

```ts
mayUse(ref: { ownerKey; submissionId }, purpose: PurposeId, recipientId: string): Promise<boolean>
```

Allows only when all hold:

- Account not `erasing`; Submission not in `deletedSubmissions`.
- `tag.purposes[purpose].state === 'granted'`.
- `purposeVersion >= catalog.minAcceptedVersion` for the purpose.
- `tag.purposes[purpose].epoch === account.purposeEpochs[purpose]`. A revocation committed but not yet fanned out denies here.
- Recipient is `active`, and its agreement lists the purpose.

Any read error denies. After allowing, the caller applies the purpose's `projection` before data leaves the function.

Late binding is the point: a revocation stops use at commit, not when cleanup finishes.

### Consumers

| Consumer                           | Change                                                           |
| ---------------------------------- | ---------------------------------------------------------------- |
| `sharedSightings`, `sharedPhoto`   | Call `mayUse(…, 'partner.rescue', orgId)` beside existing checks |
| Research export (new)              | Rebuild from tags each run; never reuse an old manifest          |
| Training manifest (FeralSegmentor) | Same; each run lists only Submissions allowed now                |
| Partner pull API (new)             | Pull only; no push. Revocations feed at `?since=`                |

Pull keeps the recipient's copy small and lets revocation stop access instantly. Each delivered item is a `deletion_requested`-capable lineage entry.

## 5. Downgrade on revocation

1. User switches a purpose off. The client queues an ADR-0009 choice, `granted: false`.
2. `consentRecords` POST, one Firestore transaction:
   - append the event and set current (existing);
   - raise `dataUseAccounts.purposeEpochs[p]`;
   - create `dataUseJobs/{id}`: `{ ownerKey, purpose, epoch, createdAt }`.
     From commit, `mayUse` denies every tag of that purpose.
3. A Firestore trigger runs the job. Idempotent; safe to re-run; retries with backoff:
   - set each tag's purpose to `revoked`, with the new revision and epoch; batches of 400;
   - per live Derivative of the purpose:
     - creator-held: delete; set `deleted`;
     - organization share: call the existing revoke path; set `withdrawn`;
     - delivered to a recipient: create `recipientDeletionRequests/{id}` with deadline `deletionDeadlineDays`; set `deletion_requested`;
     - `irreversible`: leave; it was disclosed as a revocation limit; exclude from every later run;
   - set `processedEpochs[p] = epoch`.
4. Recipients confirm deletion through the partner API. An overdue request alerts the operator. It is an agreement breach, recorded, not retried silently.

Rules:

- Downgrade is one-way. Only a new grant event adds a purpose back.
- A re-grant never restores revoked Derivatives or recipient copies, matching "Rejoining never restores revoked content". It covers new Sightings, plus earlier ones only if **Include my earlier Sightings** is ticked.
- A grant racing a revocation follows ADR-0009 `basedOnRevision`: the revocation wins.
- Retiring a purpose, or deactivating a recipient, runs the same job for every affected account.
- Erasure (#433) downgrades everything. Tags and lineage list what to delete. The consent tombstone keeps proof only.

## 6. Organizations

Organization sharing already asks per Submission, per organization, per field. That is consent, so do not ask again at account level.

- Each organization grant writes tag purpose `partner.rescue:<orgId>`. Each revoke, leave or operator removal runs the downgrade job for that key.
- The `Permission` document becomes a registered Derivative.
- `partner.rescue` appears in Settings as a summary linking to existing sharing controls. It has no account-wide switch.

## 7. Migration

1. Map `data_collection` to `app.service` v2. `analytics` and `email_updates` stay as they are.
2. Backfill: tag every existing Submission with `app.service` only. Assume no other purpose.
3. Backfill lineage for existing backups and organization permissions.
4. Turn on `mayUse` in organization reads. Then publish the first optional purpose.
5. Feature gate: unset `EXPO_PUBLIC_CONSENT_RECORDS_URL` keeps device-only behavior and offers no optional purposes.

## 8. Tests

Per [testing.md](../../agents/testing.md). Lanes exist: unit (`functions/src/**/__tests__`), emulator (`emulator-tests/`).

Unit:

- `mayUse`: one row per failing condition, plus the allow row.
- Catalog validator: commercial class, `commercial.` id, two required purposes, decreasing version, missing `copyKey`.
- Prompt selection: new user, new purpose, `minAcceptedVersion` raised, retired purpose, reminder after 30 days.

Emulator:

- Revocation commits event, epoch and job atomically. `mayUse` denies before the job runs.
- Job re-run after partial failure finishes without duplicate deletion requests.
- Re-grant after revocation leaves old Derivatives revoked.
- Ingest uses server-time grants: grant recorded after upload does not tag that Submission, unless earlier Sightings are included.
- Organization revoke writes the tag and withdraws the Permission.

Flow (Jest, app): every checkbox starts unticked; declining all still reaches Home; Settings revoke sends one choice.

No test for sub-second overlaps of separate human actions.

## 9. Open decisions

Owner and counsel, before Beta. The design works with any answer.

1. Which purposes ship first. Recommendation: `creator.research` only; `partner.research` when the first agreement is signed.
2. Retention per purpose, and the default deletion deadline (30 days proposed).
3. Location grid size for `partner.research` (1 km proposed).
4. Whether model training is disclosed as `excludes_trained_models`, or models are retrained after revocation.
5. Legal basis for `creator.research`: consent (this design) or legitimate interest.

## Finding outside this design

`analytics-consent/index.tsx` passes `defaultChecked`, so analytics starts ticked. Under Planet49 that is not valid consent in the EU. Recommend `defaultChecked={false}`, as `email-opt-in` already does.

## Sources

- GDPR Art. 6(1)(a), 7, 17: consent, proof, withdrawal, erasure.
- CJEU C-673/17 (Planet49): pre-ticked boxes are not consent.
- EDPB Guidelines 05/2020 on consent: granularity, no bundling, no consent walls.
- Apple App Review Guideline 5.1.1: features must not depend on optional data.
- Sticky policies and late binding: Pearson & Casassa-Mont, "Sticky Policies", IEEE Computer 44(9), 2011.
- Project: [ADR-0008](../../adr/0008-firestore-for-organizations.md), [ADR-0009](../../adr/0009-firestore-consent-records.md), [consent timing](../../references/consent-timing-best-practices.md), [organization sharing](../organization-membership-and-sharing.md).
