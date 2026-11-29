---
topic: sign-in-method
status: active
last_reviewed: 2026-11-29
governs:
  - src/features/settings/screens/settings/index.tsx
  - src/features/settings/screens/settings/PasswordResetDialog.tsx
  - src/features/auth/hooks/usePasswordReset.ts
derives_from: ['#400']
---

# Sign-In Method Design Decision

## Context

- Settings / `SettingsScreen`: a "Sign-In" card shows how the account signs in and the one matching action.
- Reset Password dialog / `PasswordResetDialog`: confirms, then sends the reset email.
- The legacy device password (`hasPassword` in `src/utils/api.ts`) named in #400 no longer exists. Nothing in `src` reads it, so there is nothing to keep or remove.

## Design Specifications

- The "Sign-In" card sits directly above the Your Data card. It shows only when signed in.
- An account has one sign-in method. The card shows one status and at most one action.
- Email and password account: status "Signed in with email"; action "Reset Password".
- Provider account (Google, Apple, Facebook): status "Signed in with <Provider>". No action.
- A provider account never sees "Reset Password". No account ever sees an unlink action.
- A provider account sees one hint line, "To disconnect <Provider>, delete your account.", only while the Delete Account card is shown.
- "Reset Password" opens a confirmation that names the masked address (`d***@feralspotter.local`) and offers Cancel and "Send Reset Email".
- Cancel sends nothing.
- While sending, the dialog shows a busy state and cannot be dismissed.
- Success closes the dialog and shows "Check your email".
- Failure closes the dialog and shows "Could not send the reset email".

## Reason

- A provider account has no app password; a reset action would do nothing for it.
- Unlinking the only sign-in method would lock the user out, so unlink is never offered. Account deletion is the way to disconnect.
- Naming the masked address lets the user spot a wrong address without exposing it.
- The card follows the signed-in user, so it is right after a sign-in change.
