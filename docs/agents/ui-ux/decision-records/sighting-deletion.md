---
topic: sighting-deletion
status: active
last_reviewed: 2026-11-29
governs:
  - src/features/settings/screens/settings/index.tsx
  - src/features/settings/screens/settings/SightingDeletionDialogs.tsx
  - src/features/settings/screens/settings/DeletionIdentityStep.tsx
  - src/workflows/sighting-deletion/hooks/useSightingDeletion.ts
derives_from: ['#537', '#401']
---

# Sighting Deletion Design Decision

## Context

- Settings screen / `SettingsScreen`: a "Your Data" card with a "Delete My Sightings" button, just above the Account card.
- Deletion guard / `SightingDeletionDialogs`: the warning and the identity step. The identity step is shared with account deletion (`DeletionIdentityStep`).

## Design Specifications

- The Your Data card sits just above the Account card. Its only action is "Delete My Sightings", in the danger style.
- The card shows only when the Sighting deletion service is configured and the user is signed in.
- Pressing it opens a warning that all the user's Sightings and their photos will be deleted from the research database.
- The warning states that the account stays, that photos saved on this device stay, and that a draft that is not sent stays.
- The warning states that deletion stops further use of the data it erases and does not recall data already exported, analyzed or used to train models. This matches the account deletion warning in meaning.
- Cancel on any step closes the guard and deletes nothing.
- The user proves their identity before deletion: a password account enters its password; a provider account signs in again through the provider's own sheet. A provider failure never opens the password step.
- The action in the warning and in the password step is "Delete My Sightings".
- While deletion runs, the guard shows a busy state and cannot be dismissed.
- While a send is running, the button opens no warning. A message says to try again after the send ends. The same check runs again before the request.
- After deletion the app shows "Sightings deleted" and the Sightings list on the device no longer holds the deleted Sightings. A draft that is not sent stays on the device. The user stays signed in.
- A refusal or failure keeps everything and shows "Could not delete Sightings".
- When the server's answer is lost and the outcome cannot be confirmed, the message says so and that the Sightings list will refresh from the server. The device list is kept.
- When the server needs a recent sign-in, the message asks the user to sign in again.

## Reason

- Deletion cannot be undone, so it needs a specific warning, a specific target and a deliberate confirmation.
- It reuses the account deletion steps so the two guards behave alike. It needs one confirmation, not two, because the account is not at stake.
- A Sighting still being sent is not yet on the server, so deleting during a send would leave it behind.
- The user must know the limits of deletion before choosing it.
- A rare destructive action stays away from everyday settings.
