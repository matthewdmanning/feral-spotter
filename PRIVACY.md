# FeralSpotter Privacy Policy

**Repository draft · December 2, 2026**

This notice describes how FeralSpotter, a mobile app for recording feral cat
sightings, handles information. It reflects the `updated-privacy` branch.
Availability can vary by build and server configuration. The implementation
notes below identify what needs confirmation before this notice is published
for a live release.

## Privacy notice

### Information we collect and why

| Information                            | How FeralSpotter uses it                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account information                    | Firebase Authentication handles sign-in. FeralSpotter uses an account identifier, email address, and available display name to identify the account and associate it with its data. Email/password and Google sign-in are supported in the current code. Google handles its own sign-in screen when you choose that option.                                                   |
| Sighting information                   | You can submit photos, cat descriptions, annotations, a location and time, and observations such as whether a cat appears injured. FeralSpotter uses this information to record sightings and maintain its research collection. Photos can include their embedded metadata. Location and time can come from your device, selected photos, or corrections you enter.           |
| Drafts and uploads                     | Drafts and the app’s Sighting history are stored on your device. A photo can upload to private cloud storage as soon as you add it to a draft. Final submission sends the Sighting metadata.                                                                                                                                                                                  |
| Device access and consent              | Your OS controls camera, location, photo-library, and gallery-save access. FeralSpotter can record access states it observes while you are signed in. It also records choices about its data disclosure, analytics, and email updates when consent recording is configured. The history helps establish which disclosure applied and what the app observed or what you chose. |
| Organization participation and sharing | If the feature is available, FeralSpotter handles memberships, sharing choices, and interactions such as comments and reactions. If you choose to share a Sighting, the confirmation shows the fields involved. Those can include an approximate area and cat count, and may include precise location, photos, cat details, or contact fields, depending on your choices.     |
| Optional analytics and diagnostics     | With analytics enabled and configured, PostHog receives app usage and lifecycle events, diagnostic information, and error or crash reports associated with an analytics identifier tied to your account. These help the project understand app use and investigate errors.                                                                                                    |
| Optional email updates                 | With email updates enabled and configured, EmailOctopus processes your email address and subscription status to send updates and manage delivery and unsubscribe requests.                                                                                                                                                                                                    |
| Service operation                      | The backend keeps upload quota records and technical records used to operate the service, handle retries, and prevent deleted data from being written again.                                                                                                                                                                                                                  |

You choose which photos to add. The device may offer limited photo-library
access. You can change device access in system settings. Changing that access
affects future use, while previously uploaded copies are handled through the
deletion controls below.

### Who can receive information

- **Google Firebase and Google Cloud** provide authentication, backend
  processing, and cloud storage. Map views can use Google Maps on Android.
- **PostHog** and **EmailOctopus** support the optional features described
  above when configured for the release.
- **Participating organizations** may be able to view the fields authorized
  for their organization when shared access is enabled. Selecting an
  organization records a permission. It does not send an automatic notice or
  request a rescue response. Anonymous sharing suppresses selected contact
  details in the organization view. A Sighting may still contain details
  that identify a person or place.

### Choices and deletion

- **Analytics and email updates.** Manage each choice separately in Settings.
  Turning off analytics stops future optional analytics collection. Use the
  data deletion control to request removal of analytics associated with the
  account. You can also unsubscribe using the link in an update email.
- **Sharing.** Use sharing controls to revoke access to a Sighting or the
  applicable organization. Revoking access affects future access through
  FeralSpotter. Copies already exported, analyzed, or used in research cannot
  be recalled through this control.
- **Delete My Data.** Where available, this action requests removal of your
  stored and in-flight Sightings, configured backups, and account-linked
  analytics. It keeps your account, consent choices, email subscription, and
  organization memberships. Sighting sharing records may remain in the
  current implementation. Cleanup of app drafts and history applies to the
  requesting device. Photos saved to your device’s photo library remain.
- **Delete Account.** Where available, this action removes sign-in access,
  requests removal of the mailing-list contact and analytics, and clears
  applicable organization records and configured backups. Use **Also delete
  my Sightings** to request removal of primary Sightings. Otherwise those
  Sightings remain in the research collection. Comment text can remain with
  the author attribution removed. Some consent proof and safeguards remain
  as described below.

Both deletion actions require recent sign-in. Analytics removal is queued
by the provider and may finish after the app responds. Signing out or
uninstalling the app does not erase information held by the service.

### Retention and safeguards

- The backend is designed to sweep an unsubmitted upload folder once it has
  no final Sighting record and all objects in it are older than seven days.
  The sweep runs on a schedule.
- The project design retains minimal, pseudonymous proof of certain consent
  choices for three years after account erasure. This depends on the
  deployed expiration settings. Device permission observations are removed
  with active account consent records.
- The service keeps limited deletion markers to block late writes.
  Pseudonymous upload-quota records may survive account deletion to enforce
  lifetime limits.
- Cloud Storage access is restricted by account and upload rules. Firestore
  access is mediated by authenticated backend functions. Configured backups
  can hold a copy of Sighting metadata and a cropped image.

### Privacy requests and changes to this notice

Depending on the law where you live, you may have rights to access, correct
or delete personal information, withdraw consent, obtain a copy, restrict
or object to certain uses, or complain to your privacy regulator. The release
notice will identify the operator and give its private contact for these
requests. During alpha, use the private contact supplied with your testing
invitation if one was provided. Keep personal information and deletion
requests out of public GitHub issues.

When this notice changes, the dated version should explain the change. The
project should tell users about material changes before the new use begins
and obtain a new choice when required.

## Project decisions

These are product choices. Deployment and configuration determine whether a
particular build applies them.

| Decision                            | Scope                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Private, account-linked submissions | Store Sighting metadata and submitted photos in private Cloud Storage. The account association supports ownership, upload limits, and deletion.                              |
| Separate optional choices           | Keep analytics, email updates, and organization sharing separate from the general data disclosure. OS authorization governs what the app can access on the device.           |
| Versioned consent and sharing       | Retain evidence of the version shown for application disclosures. Store current consent or sharing state for enforcement and separate records for history where implemented. |
| Distinct deletion actions           | Preserve the account under **Delete My Data**. Give the user a separate choice about keeping Sightings under **Delete Account**.                                             |
| Limited retained evidence           | Retain minimal consent proof under the configured three-year policy and keep operational deletion and quota markers as needed for their documented purposes.                 |

[Submission storage decision](docs/adr/0005-firebase-storage-for-uploads.md) ·
[Email updates decision](docs/adr/0007-emailoctopus-for-email-updates.md) ·
[Organization data decision](docs/adr/0008-firestore-for-organizations.md) ·
[Consent records decision](docs/adr/0009-firestore-consent-records.md)

## Implementation and limits

- **Consent and permissions.** Firestore stores append-only disclosure,
  analytics, and email choice events and a separate current-choice snapshot.
  Disclosure v3 describes the account-linked history of camera, foreground
  location, photo-library, and gallery-save access. These device events store
  the observed state or request outcome, the app disclosure version,
  timestamps, app version, platform, and an account-scoped installation ID.
  The app records the first observed state, later observed changes, and
  request results it receives. Changes that occur and reverse between checks
  are unavailable. The recorded version identifies the FeralSpotter
  disclosure. The OS controls the system prompt wording. The signed-in
  history begins with what the app observes after sign-in. [Consent code](functions/src/consent/firestoreConsentDb.ts) · [Permission history implementation](docs/implementations/2026-11-25-consent-records.md)
- **Sharing.** The backend writes immutable receipts for successful grants,
  explicit declines, revocations, and replacement decisions. Those receipts
  include a sharing disclosure version and relevant catalog and field
  selections. The receipts omit contact values, coordinates, and Sighting
  contents. Draft edits and older timestamp-only receipts cannot provide
  a complete past decision history. [Sharing implementation](docs/implementations/2026-11-09-feat-organization-sharing.md)
- **Local and cloud data.** Firebase Auth holds sign-in identity. Firestore
  holds consent and organization data and can hold backup metadata. The
  canonical Submission metadata is in Cloud Storage. General preferences
  and the local Sighting list do not have complete cloud restoration.
  Account-scoped consent choices can be restored during sign-in when the
  consent endpoint is configured. [Backend architecture](docs/agents/backend.md) · [Draft boundary](docs/adr/0006-submission-draft-boundary.md)
- **Deletion gaps.** **Delete My Data** currently leaves per-Sighting sharing
  records and can include later Sightings if a partial deletion is retried.
  Both actions use the configured backup bucket. Previously written backups
  and their Firestore metadata can remain if the configuration changes or
  is removed. The expiry policy for retained consent proof depends on the
  deployed Firestore TTL configuration. [Data deletion](functions/src/erasure/deleteUserData.ts) · [Account deletion](functions/src/erasure/eraseAccount.ts) · [Cleanup adapters](functions/src/erasure/adapters.ts) · [TTL configuration](firestore.indexes.json)

## Best practices and publication review

These are review criteria for the project. They do not describe verified
production behavior.

- **Explain collection at the point of use.** Keep permission prompts
  specific to the relevant feature, describe early photo uploads before users
  add photos, separate optional purposes, and provide an accessible way to
  change choices. Preserve the wording behind each disclosure version.
  [ICO guidance on privacy information](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-be-informed/) · [EDPB consent guidance](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-052020-consent-under-regulation-2016679_en)
- **Minimize and secure the data.** Limit analytics and audit events to fields
  needed for their stated purpose. Restrict access to precise locations,
  contact fields, source images, and backups. Test owner isolation and
  revocation with the actual backend.
- **Verify end-to-end erasure.** Confirm deletion covers historical storage
  locations and downstream copies. Keep retries scoped to the original
  request and test that restores and late writes cannot resurrect deleted
  records. Confirm that any retained metadata has a defined purpose and
  expiry or review schedule.
- **Complete the release notice.** Confirm the legal operator and private
  contact, applicable legal bases, age eligibility, rights and complaint
  process, recipients and research or model-training uses, processing
  regions and international transfer safeguards, and retention for active
  records, retained Sightings, vendor data, backups, and operational logs.
  Verify the live feature flags, functions, rules, and TTL before making
  production claims. Align the in-app disclosure and store privacy
  declarations with the released build.
