---
status: proposed
---

# Data use tags and per-purpose consent

Each Data use tag links to one data sharing agreement. Users grant or decline each tag. Every Submission records its Tag states, and every copy points to that record. Revocation downgrades it.

Proposed 2026-11-29. Design: [data use tags spec](../planning/grilling/2026-11-29-data-use-tags-spec.md).

## Why

- New use cases need consent per agreement. One bundled "I agree" is not specific consent (EDPB 05/2020).
- A use case added later must reach existing users like a terms change, without blocking features.
- The record of what a user permitted must stay with the data and its copies, and change when they revoke.

## Decision

- **Scope**: a record only. No sharing, delivery, partner verification or enforcement of agreement terms.
- **Catalog**: tags and their agreements are versioned Firestore config, published by script, immutable per version. Parties are the creator or non-commercial; the validator rejects others.
- **Consent**: each tag is an ADR-0009 choice of kind equal to the tag id (`data_use.<name>`). Checkboxes start unticked. A new or materially changed tag prompts for itself only.
- **States**: a Storage trigger stamps each Submission from server-time grants. Copies hold `uidKey` and `submissionId`, so one record serves all copies.
- **Downgrade**: revocation raises the tag epoch in the consent transaction, so stale states read as revoked at commit. An idempotent job then rewrites the records. Only a new grant reverses it.
- **Transparency**: a public tag register, agreement links, and each user's choice history in Settings.

## Consequences

- Reopens ADR-0009's fixed three kinds: kinds become catalog-driven. `data_collection` maps to `data_use.app_service`.
- Extends ADR-0008 with server-only collections `dataUseCatalog`, `dataUseAccounts`, `dataUseStates`, `dataUseJobs`.
- First tags (owner, 2026-11-29): `data_use.vision_models` and `data_use.population_prediction`. Their agreements do not apply to community sharing (organization sharing, shared pins). No release with them until the rescue-group agreement is in place. Basis: consent, GDPR Art. 6(1)(a); counsel to confirm. Revocation deletes training copies. Trained models are not retrained.
- New copies in the pipeline must keep the Submission reference.
- Copy stays in the bundled copy file, so a new tag needs an app release.
- Not legal advice: counsel should confirm legal basis and agreement periods before Beta.
