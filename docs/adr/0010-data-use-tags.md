---
status: proposed
---

# Data use tags and per-purpose consent

Submission data carries server-written tags naming the purposes it may be used for. Purposes come from a published catalog. Revocation downgrades every tag and every copy.

Proposed 2026-11-29. Design: [data use tags spec](../planning/grilling/2026-11-29-data-use-tags-spec.md).

## Why

- New uses (creator research, non-commercial partners) need consent per purpose. One bundled "I agree" is not specific consent (EDPB 05/2020).
- A use case added later must reach existing users like a terms change, without blocking optional features.
- Copies spread: backups, organization shares, exports, training sets. Consent on the account alone cannot show what each copy may do.
- Revocation must stop use at once, even while cleanup of copies is still running.

## Decision

- **Catalog**: purposes and non-commercial recipients are versioned Firestore config, published by script, immutable per version. The validator rejects commercial recipients.
- **Consent**: each purpose is an ADR-0009 choice of kind `purpose:<id>`. Optional checkboxes start unticked. A new or materially changed purpose prompts only for itself and never blocks a feature.
- **Tags**: a Storage trigger tags each Submission from the server-time grants. Each tag entry stores the consent revision and the purpose epoch.
- **Lineage**: each Derivative is registered with its source, purpose and recipient before it is made.
- **Enforcement**: one `mayUse` check guards every use. A revocation raises the purpose epoch in the consent transaction, so stale tags deny at commit. Errors deny.
- **Downgrade**: an idempotent job revokes tags, deletes creator copies, withdraws organization shares and sends deletion requests to recipients. Only a new grant adds a purpose back. It never restores revoked copies.
- **Organizations**: per-Submission grants stay as built and write `partner.rescue:<orgId>` tag entries.

## Consequences

- Reopens ADR-0009's fixed three kinds: kinds become catalog-driven. `data_collection` maps to `app.service`.
- Extends ADR-0008: new server-only collections `dataUseCatalog`, `dataUseAccounts`, `dataUseTags`, `dataUseLineage`, `dataUseJobs`, `recipientDeletionRequests`.
- Copy stays in the bundled copy file, so a new purpose needs an app release.
- Anonymized aggregates and trained models may survive revocation. The prompt must say so per purpose.
- Not legal advice: counsel should confirm legal basis, retention and deletion deadlines before Beta.
