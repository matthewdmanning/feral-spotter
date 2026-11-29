# Spec: data use tags and per-purpose consent

Status: proposed design, not built. Decision record: [ADR-0010](../../adr/0010-data-use-tags.md).

## Scope

A data use tag records which data sharing agreements a user consented to, for each Submission. It is a record, not a mechanism.

The feature:

- defines tags, each linked to one data sharing agreement;
- asks users to grant or decline each tag;
- stamps tag states on each Submission and keeps them with every copy in the app's pipeline;
- downgrades tag states when a user revokes;
- shows users, plainly, what each tag means and what they chose.

The feature does not:

- share, send, export or deliver code, data or information to anyone;
- verify any party to an agreement, or any use of data;
- enforce an agreement's terms.

Agreement parties are the app creator and non-commercial third parties. The catalog validator rejects commercial parties.

Not covered: analytics and email consent (ADR-0009 kinds, unchanged).

## Goals

1. Tags are configuration, not code. A new use case is a new tag, like a terms-of-service change.
2. New users see every optional tag at once, each with its own checkbox.
3. Existing users see only tags that are new or materially changed.
4. Each Submission's tag states follow it through the pipeline.
5. Revocation downgrades the tag on every Submission and every copy.
6. Users can always see each tag, its agreement and their own history of choices.

## Vocabulary

Proposed terms. Add them to [domain.md](../../agents/domain.md) when ADR-0010 is accepted.

| Term                       | Meaning                                                                                  | Avoid                |
| -------------------------- | ---------------------------------------------------------------------------------------- | -------------------- |
| **Data sharing agreement** | Terms with one party (creator or non-commercial third party): use, data classes, period. | DSA (in UI copy)     |
| **Data use tag**           | A catalog entry linked to one Data sharing agreement. Users grant or decline it.         | label, flag, purpose |
| **Tag catalog**            | Server-published, versioned list of Data use tags and their agreements.                  | config, policy file  |
| **Tag state**              | Per Submission and tag: `granted` or `revoked`, with the consent that set it.            | permission           |
| **Downgrade**              | Changing a Tag state from `granted` to `revoked`. Only a new consent reverses it.        | expire, unshare      |
| **Tag epoch**              | Per account and tag counter, raised by each revocation. A stale state reads as revoked.  | version              |

## Naming

Everything for this feature uses one prefix, cased by each location's convention:

| Where                     | Form                   | Examples                                                            |
| ------------------------- | ---------------------- | ------------------------------------------------------------------- |
| Tag ids and consent kinds | `data_use.<name>`      | `data_use.vision_models`, `data_use.population_prediction`          |
| Firestore collections     | `dataUse<Name>`        | `dataUseCatalog`, `dataUseAccounts`, `dataUseStates`, `dataUseJobs` |
| Types and functions       | `DataUse…`, `dataUse…` | `DataUseTag`, `DataUseTagId`, `DataUseClass`, `dataUseTagState`     |
| Storage custom metadata   | `data_use_<name>`      | `data_use_tags`, `data_use_copy_for`                                |
| Copy keys                 | `dataUse.<name>`       | `dataUse.visionModels` in `consentDisclosure.json`                  |
| Folders                   | `data-use`             | `functions/src/data-use/`, `src/features/data-use/`                 |

Fields inside these records (`tagVersion`, `epochs`) need no prefix. Data classes (`photos`, `time.hour`) are not tags and keep their names.

## 1. Tag catalog

Published by script, like the organization catalog (`scripts/publish-organization-catalog.mjs`). Firestore, server-only (ADR-0008):

- `dataUseCatalog/current`: pointer to the live version.
- `dataUseCatalog/versions/{n}`: immutable after publish.

```ts
interface DataUseCatalog {
  catalogVersion: number
  tags: DataUseTag[]
}

interface DataUseTag {
  id: string // 'data_use.<name>', e.g. 'data_use.vision_models'
  version: number // bump on any material change
  minAcceptedVersion: number // grants below this no longer count
  required: boolean // true only for data_use.app_service
  retired?: true // kept so old states still resolve
  dataClasses: DataUseClass[] // which Submission data the agreement covers
  agreement: {
    id: string
    version: number
    party: string // display name, or the category, e.g. 'Vetted local rescue groups'
    partyType: 'creator' | 'noncommercial'
    url: string // public text of the agreement
    signatories?: { name: string; signedAt: string }[] // one agreement signed by many parties
  }
  copyKey: string // key under `dataUse` in consentDisclosure.json
}

type DataUseClass =
  | 'photos'
  | 'cats'
  | 'time.exact'
  | 'time.date' // date only
  | 'time.hour' // date and hour of day; minutes dropped (proposed)
  | 'location.precise'
  | 'contact'
```

Approximate time classes are derived at copy time from photo time, never the submit moment. Each photo's time is in `metadata.json` `photo_times` (ADR-0003, 2026-11-24 amendment). Source order: camera shutter, then EXIF, then the user's manual time. A photo with `time_source: 'unknown'` copies no time. The exact time never enters the copy.

Validator, run at publish and at function start:

- Every tag id matches `^data_use\.[a-z][a-z0-9_]*$`. The party lives in `agreement`, not the id, so a party change never renames a tag.
- `partyType` must be `creator` or `noncommercial`.
- Exactly one `required` tag: `data_use.app_service`.
- `version` never decreases. A removed tag stays as `retired`.
- `copyKey` must exist in the bundled copy file. Copy changes ship in an app release, so text stays reviewed.
- `agreement.url` must be HTTPS.

Material change, which bumps `version`: a new data class, a new party category, a new use, a longer period, or a new agreement version. Wording fixes do not bump it.

Adding a signatory under the same agreement is not material. GDPR Art. 13(1)(e) allows naming recipient categories. The public register (section 5) still lists each signatory by name and date.

### Starting catalog

Decided by the owner, 2026-11-29. Only these tags for now.

| Tag                              | Party                                  | Use                                                                                                     | Data classes                              |
| -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `data_use.app_service`           | creator                                | Run the app (existing disclosure)                                                                       | all                                       |
| `data_use.vision_models`         | creator                                | Train computer vision models, used in the app and to identify cats in app data                          | photos, cats, location.precise, time.date |
| `data_use.population_prediction` | creator and vetted local rescue groups | Improve prediction of feral cat populations. Shared with vetted local rescue groups under the agreement | location.precise, time.hour               |

- `data_use.app_service` is today's `data_collection` disclosure (`CONSENT_VERSION` 2). It is not a checkbox. Withdrawing it is Delete My Data.
- `data_use.vision_models`: `cats` covers cat details and Box Annotations. Training copies strip Photo EXIF.
  - Inputs vary by model. Most models take photos only.
  - Re-identification models also take the exact Submission location and approximate time, to weigh match probability.
  - Exact coordinates are precise location. Consent copy states it, and store labels declare it. Owner decision, 2026-11-29.
  - Each training run copies only the classes that model needs.
  - Revocation: the downgrade job deletes the Sighting's training copies. No later run uses it.
  - Models already trained are not retrained. They stay in use. Copy states this limit.
- `data_use.population_prediction`: one agreement, signed by each vetted group (`signatories`). Vetting happens outside the app and is described in the agreement. The tag records consent only. Population models take approximate time of day (`time.hour`). Owner decision, 2026-11-29. The hour comes from photo time (above).
- The agreements for `data_use.vision_models` (re-identification included) and `data_use.population_prediction` do not apply to community sharing: organization sharing, shared pins and their interactions. Community sharing keeps its own per-Sighting consent. Owner decision, 2026-11-29.

### Release gate

The app does not release with optional tags until the agreement for `data_use.population_prediction` is in place. Owner decision, 2026-11-29.

- The validator rejects a tag whose `agreement.url` is missing.
- Publish `data_use.vision_models` and `data_use.population_prediction` only once each agreement text is public.

### Legal basis

Consent, GDPR Art. 6(1)(a), for both optional tags. Owner decision, 2026-11-29. Counsel to confirm.

Why consent:

- The tags are optional and separable from running the app.
- Precise location shared outside the app is the strongest case for opt-in.
- Colorado, Connecticut and Virginia require opt-in for precise geolocation.
- Apple guideline 5.1.2 requires permission before sharing personal data.

Rejected:

| Basis                                      | Reason                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| Contract, 6(1)(b)                          | Read narrowly (EDPB 2/2019). Neither tag is needed to run the app.             |
| Legitimate interests, 6(1)(f)              | Possible for training (EDPB Opinion 28/2024). Weak for sharing exact location. |
| Public task, 6(1)(e)                       | Applies only if a public body runs the app.                                    |
| Legal obligation, vital interests (c), (d) | Do not apply.                                                                  |

Consequence: a withdrawal stops future use only. Earlier use stays lawful (GDPR Art. 7(3)).

`data_use.app_service` keeps its current basis. Choosing it is outside this spec.

## 2. Consent prompt

Copy lives in `src/features/permissions/copy/consentDisclosure.json` under each `copyKey`. Per [ui-ux-standards.md](../../agents/ui-ux-standards.md): state the party, the use, the data and the period. Do not narrate controls.

### New users

One screen after the `data_use.app_service` disclosure, in the existing chain (`continueConsentChain`):

- One row per optional, non-retired tag: party, use, data classes, a link to the agreement.
- Every checkbox starts unticked. Pre-ticked boxes are not valid consent (CJEU C-673/17, Planet49).
- One **Continue** button. No "Accept all" unless "Decline all" sits beside it with equal weight.
- Declining never blocks a feature (EDPB 05/2020; Apple 5.1.1).
- Each row sends one ADR-0009 choice: kind equal to the tag id (`data_use.<name>`), `granted`, `tagVersion`, `agreementVersion`, `catalogVersion`.

### Catalog change (terms-of-service pattern)

The app reads `dataUseCatalog/current` with the consent records at session start: same request, same wait (ADR-0009).

- `data_use.app_service` version above the accepted one: gate, as a `CONSENT_VERSION` bump does today.
- Optional tag new, or granted below `minAcceptedVersion`: a "New data choices" sheet lists only those tags. Not blocking.
- **Not now** leaves the tag unanswered, which counts as not granted. One reminder after 30 days, then Settings only.
- A grant at or above `minAcceptedVersion` but below `version` keeps counting at its old terms. The sheet offers the new terms.
- Retired tag: states downgrade as on revocation. No prompt.

### Settings → Data permissions

- One switch per tag, with the same facts and agreement link. Revoking is one tap, as easy as granting (GDPR Art. 7(3)).
- Status per tag: granted, not granted, or changed since you agreed.
- History: each choice with its date and agreement version, from the ADR-0009 events.
- Granting offers **Include my earlier Sightings**, unticked. Unticked, the grant covers Sightings submitted from now on.

## 3. Tag states

Server-written only. Clients never write a Tag state.

`dataUseAccounts/{uidKey}`:

```ts
{
  epochs: Record<DataUseTagId, number> // raised by each revocation
  processedEpochs: Record<DataUseTagId, number> // raised when its downgrade job finishes
}
```

`dataUseStates/{uidKey}/submissions/{submissionId}`:

```ts
{
  submissionId: string
  catalogVersion: number // live when first stamped
  tags: Record<
    DataUseTagId,
    {
      state: 'granted' | 'revoked'
      tagVersion: number
      agreementVersion: number
      consentRevision: number // ADR-0009 revision that set this state
      epoch: number // epochs[tag] when written
      since: Timestamp
    }
  >
}
```

An absent tag means not granted. `data_use.app_service` is implied for every stamped Submission.

### Stamping at ingest

A Storage finalize trigger on `metadata.json` (the `backupSubmission` pattern) writes the record in one transaction from the account's current consent snapshot. Server time decides which grants apply, never device time (ADR-0009). Until stamped, a Submission reads as `data_use.app_service` only.

### Following the data

Copies inside the app's own pipeline hold a reference, not a copy of the state:

- Every copy keeps `uidKey` and `submissionId`. Existing copies already do: `submission-backups/{uidKey}/{submissionId}/`, organization `Permission.submissionId`.
- Storage copies also carry custom metadata `data_use_tags`: the granted tag ids at write time. It is a convenience for audits. The Firestore record wins on any difference.
- A new kind of copy must keep the reference. Reviews check this.

Because copies point at one record, one downgrade reaches all of them.

### Reading a state

One helper answers for every caller:

```ts
dataUseTagState(ref: { uidKey; submissionId }, tagId: DataUseTagId): Promise<'granted' | 'revoked'>
```

`granted` only when the record says `granted`, `tagVersion >= minAcceptedVersion`, and the record's `epoch` equals `dataUseAccounts.epochs[tagId]`. Anything else, including a read error, is `revoked`. A revocation therefore reads as revoked at commit, before the job rewrites records.

The helper reports what the user permitted. It does not verify or control any use.

## 4. Downgrade on revocation

1. The user switches a tag off. The client queues an ADR-0009 choice, `granted: false`.
2. `consentRecords` POST, one Firestore transaction:
   - append the event and set current (existing);
   - raise `dataUseAccounts.epochs[tag]`;
   - create `dataUseJobs/{id}`: `{ uidKey, tagId, epoch, createdAt }`.
3. A Firestore trigger runs the job. Idempotent; safe to re-run; retries with backoff:
   - set the tag to `revoked` on each of the account's records, in batches of 400;
   - rewrite `data_use_tags` metadata on the account's Storage copies;
   - delete copies made only for that tag, such as `data_use.vision_models` training copies;
   - set `processedEpochs[tag] = epoch`.

Copies made only for a tag record it as `data_use_copy_for` in their Storage metadata. The job finds them by `uidKey` and `data_use_copy_for`. Trained models are not copies of a Sighting and are left as they are.

Rules:

- Downgrade is one-way. Only a new grant event sets `granted` again.
- A re-grant covers new Sightings, plus earlier ones only when **Include my earlier Sightings** is ticked.
- A grant racing a revocation follows ADR-0009 `basedOnRevision`: the revocation wins.
- Retiring a tag runs the same job for every account that granted it.
- Erasure (#433) removes the records with the data. The consent tombstone keeps the proof.

## 5. Transparency

- A public page lists every tag, version, party and agreement, current and retired. It is generated from the catalog.
- Each agreement link opens the agreement's own published text.
- Prompt copy states what the tag does not do: it records permission; it does not monitor the party's use.
- Users see their history in Settings. The server keeps proof per ADR-0009.

## 6. Migration

1. Map `data_collection` to `data_use.app_service` v2. `analytics` and `email_updates` stay as they are.
2. Backfill: stamp every existing Submission with `data_use.app_service` only. Assume no other grant.
3. Publish the optional tags once the release gate (section 1) is met.
4. Unset `EXPO_PUBLIC_CONSENT_RECORDS_URL` keeps device-only behavior and offers no optional tags.

## 7. Tests

Per [testing.md](../../agents/testing.md). Lanes exist: unit (`functions/src/**/__tests__`) and emulator (`emulator-tests/`).

Unit:

- `dataUseTagState`: one row per condition that returns `revoked`, plus the `granted` row.
- Validator: commercial party, two required tags, decreasing version, missing `copyKey`, non-HTTPS URL.
- Prompt selection: new user, new tag, `minAcceptedVersion` raised, retired tag, 30-day reminder.

Emulator:

- Revocation commits event, epoch and job together. `dataUseTagState` reads `revoked` before the job runs.
- A job re-run after partial failure ends in the same records.
- Re-grant without earlier Sightings leaves old records `revoked`.
- Revoking `data_use.vision_models` deletes its training copies and no other copy.
- A re-identification training copy holds the exact location and a date, never the exact time.
- A population copy holds the date and hour, never minutes.
- Copied time comes from `photo_times`, never the submit moment. An `unknown` photo copies no time.
- A grant recorded after upload does not mark that Submission, unless earlier Sightings are included.

Flow (Jest, app): every checkbox starts unticked; declining all still reaches Home; a Settings revoke sends one choice.

No test for sub-second overlaps of separate human actions.

## 8. Open decisions

Owner and counsel, before Beta. The design works with any answer.

What project docs already say, checked 2026-11-29:

1. **Which tags ship first.** Decided: the two tags in section 1. Follow-ups found in project docs:
   - The shipped v2 disclosure (`consentDisclosure.json`) names only collection and upload. Neither use is stated today.
   - [privacy-nutrition-labels.md](../../references/privacy-nutrition-labels.md) declares photos and location for App Functionality only. Re-audit it when the tags ship: location sharing with rescue groups may count as "shared" on Play.
2. **Period each agreement covers.** Not decided. The roadmap puts retention on the website's data-transparency page (Alpha scope, not built). ADR-0009 sets only the three-year consent tombstone. That page can host the public tag register (section 5). Proposed, per data class (GDPR Art. 5(1)(e); CCPA requires a period per category):

   | Tag                              | Data                                      | Proposed period                                                                                  |
   | -------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
   | `data_use.vision_models`         | Photos, no EXIF                           | Training copy kept until revoked or erased, then deleted; reviewed every 2 years                 |
   | `data_use.vision_models`         | Cat details, description, Box Annotations | Same as its photo                                                                                |
   | `data_use.vision_models`         | Exact location, approximate time          | Same as its photo                                                                                |
   | `data_use.vision_models`         | Trained models                            | Not retrained; no period                                                                         |
   | `data_use.population_prediction` | Exact location, approximate time of day   | Groups keep points 2 years, then aggregate; delete within 30 days on revocation or agreement end |
   | Agreement term                   | —                                         | 2 years, renewable after review                                                                  |

3. **Legal basis.** Decided: consent (section 1).

## Sources

- GDPR Art. 5(1)(e), 6(1), 7, 12, 13, 17, 89: storage limit, bases, consent, transparency, erasure, research.
- EDPB Guidelines 2/2019 (contract basis); EDPB Opinion 28/2024 (AI models).
- Apple App Review Guideline 5.1.2: permission before sharing personal data.
- Colorado CPA, Connecticut CTDPA, Virginia VCDPA: precise geolocation is sensitive data.
- CJEU C-673/17 (Planet49): pre-ticked boxes are not consent.
- EDPB Guidelines 05/2020 on consent: granularity, no bundling, no consent walls.
- Apple App Review Guideline 5.1.1: features must not depend on optional data.
- Google Play Data safety: approximate location is an area of 3 km² or more.
- Sticky policies: Pearson & Casassa-Mont, "Sticky Policies", IEEE Computer 44(9), 2011.
- Project: [ADR-0008](../../adr/0008-firestore-for-organizations.md), [ADR-0009](../../adr/0009-firestore-consent-records.md), [consent timing](../../references/consent-timing-best-practices.md).
