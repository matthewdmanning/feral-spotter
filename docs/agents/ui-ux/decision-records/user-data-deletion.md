---
topic: user-data-deletion
status: active
last_reviewed: 2026-11-29
governs:
  - src/features/settings/screens/settings/index.tsx
  - src/features/settings/screens/settings/UserDataDeletionDialogs.tsx
  - src/features/settings/screens/settings/DeletionIdentityStep.tsx
  - src/workflows/user-data-deletion/hooks/useUserDataDeletion.ts
derives_from: ['#537', '#401']
---

# Delete My Data Design Decision

## Context

- Settings screen / `SettingsScreen`: a "Your Data" card with a "Delete My Data" button, just above the Account card.
- Deletion guard / `UserDataDeletionDialogs`: the warning and the identity step. The identity step is shared with account deletion (`DeletionIdentityStep`).

## Design Specifications

- The Your Data card sits just above the Account card. Its only action is "Delete My Data", in the danger style.
- The card shows only when the Delete My Data service is configured and the user is signed in.
- Pressing it opens a warning titled "Delete your data?". It says that all the user's Sightings and their photos are deleted: those sent, those being sent, and the current draft. It says that the analytics data collected about the user is deleted too.
- The warning states what stays: the account, the email updates choice, organization memberships and photos saved on this device. It states that, if analytics is on, new analytics data is collected after the deletion.
- The warning states that deletion stops further use of the data it erases and does not recall data already exported, analyzed or used to train models. This matches the account deletion warning in meaning.
- Cancel on any step closes the guard and deletes nothing.
- The user proves their identity before deletion: a password account enters its password; a provider account signs in again through the provider's own sheet. A provider failure never opens the password step.
- The password step offers "No password? Email me a link to set one": an email sign-in link account has no password, and Firebase cannot tell the app which kind of email account it is.
- The action in the warning and in the password step is "Delete My Data".
- While deletion runs, the guard shows a busy state and cannot be dismissed.
- While a send is running, the button opens no warning. A message says to try again after the send ends. The same check runs again before the request.
- After deletion the app shows "Data deleted". The device holds no draft and no Submission row of the user. Other accounts' rows on the device stay. The user stays signed in.
- If the draft or a row could not be cleared from the device, the app shows "Data deleted" with a message that some of the data is still on this device.
- On the device, analytics sending stops and unsent events are dropped before the request. A refusal, failure or cancel resumes analytics. On success the device analytics identity is reset and, if the user has analytics on, collection starts fresh.
- Analytics continues under a new analytics id when the user has analytics on: PostHog does not accept an erased person's id again, so the account's analytics epoch rises and names a new id (`analyticsDistinctId`). Consent choices are unchanged.
- A refusal or failure keeps everything and shows "Could not delete data".
- When the server's answer is lost and the outcome cannot be confirmed, the message says so and asks the user to try again; a retry is safe. The device list is kept.
- When the server needs a recent sign-in, the message asks the user to sign in again.

## Reason

- Deletion cannot be undone, so it needs a specific warning, a specific target and a deliberate confirmation.
- It reuses the account deletion steps so the two guards behave alike. It needs one confirmation, not two, because the account is not at stake.
- A Sighting still being sent is not yet on the server, so deleting during a send would leave it behind. Delete means delete: the draft, whose photos already upload in the background, is deleted with the rest, and analytics is data too.
- The user must know the limits of deletion before choosing it.
- A rare destructive action stays away from everyday settings.
