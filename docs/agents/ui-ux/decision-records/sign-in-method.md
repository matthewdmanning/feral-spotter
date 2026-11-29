---
topic: sign-in-method
status: active
last_reviewed: 2026-11-29
governs:
  - src/features/settings/screens/settings/index.tsx
  - src/features/settings/screens/settings/PasswordResetDialog.tsx
  - src/features/settings/screens/settings/ProviderSwitchDialog.tsx
  - src/features/auth/hooks/usePasswordReset.ts
  - src/features/auth/hooks/useProviderSwitch.ts
derives_from: ['#400']
---

# Sign-In Method Design Decision

## Context

- Settings / `SettingsScreen`: a "Sign-In" card shows how the account signs in and the one matching action.
- Reset Password dialog / `PasswordResetDialog`: confirms, then sends the reset email.
- Switch dialog / `ProviderSwitchDialog`: walks a provider account to email sign-in (owner decision 2026-11-29).
- The legacy device password (`hasPassword` in `src/utils/api.ts`) named in #400 no longer exists. Nothing in `src` reads it, so there is nothing to keep or remove.

## Design Specifications

### The card

- The "Sign-In" card sits directly above the Your Data card. It shows only when signed in.
- The card shows one status and at most one action.
- Email and password account: status "Signed in with email"; action "Reset Password".
- Provider account (Google, Apple, Facebook): status "Signed in with <Provider>".
  - When the switch is available (`UNLINK_PROVIDER_URL` is set): action "Switch to Email Sign-In". No hint.
  - When it is not: no action, and the hint "To disconnect <Provider>, delete your account." only while the Delete Account card is shown.
- A provider account never sees "Reset Password".
- A pending switch whose password or link is in place shows "Finish Switch" instead of "Switch to Email Sign-In".
- Nothing ever unlinks a provider except this switch. The last sign-in method is never removed; the server refuses it too.

### Reset Password

- "Reset Password" opens a confirmation that names the masked address (`d***@feralspotter.local`) and offers Cancel and "Send Reset Email".
- Cancel sends nothing.
- While sending, the dialog shows a busy state and cannot be dismissed.
- Success closes the dialog and shows "Check your email".
- Failure closes the dialog and shows "Could not send the reset email".

### Switch to email sign-in

1. Tap "Switch to Email Sign-In".
2. Gate. The account must have an email address and it must be verified.
   - No email: a dialog says the account has no email address (Add email is in the Communications card) and stops.
   - Not verified: a dialog says to verify the address first, and that an Apple private relay address counts, and stops. Nothing changes.
3. Explain. "Switch to email sign-in?" says the provider will be disconnected and the user then signs in with email. Choices: "Email Me a Sign-In Link" (only when `EMAIL_LINK_URL` is set), "Set a Password", Cancel.
4. Password path. The user enters a password and confirms it (same rules as Registration: at least 6 characters, both fields equal). Then the provider's own sheet re-authenticates, the password is added, and step 6 runs.
5. Link path. The provider's sheet re-authenticates, the sign-in link is mailed to the account email, and "Check your email" names the masked address. The pending switch is saved for this account, so it survives a relaunch. When the user follows the link, the app completes it while signed in and returns to Settings; the account now has a password method, so the dialog "Finish switch?" opens. "Finish Switch" runs step 6. If the server answers that the sign-in is too old, the provider's sheet runs again and step 6 retries once.
6. Disconnect. The server unlinks the provider. Success: "You now sign in with email"; the card shows "Signed in with email" and "Reset Password". The account then has one method: email.
7. Errors, each its own message:
   - the provider sheet is dismissed: nothing changes; the dialog stays (after the email method was added, it closes and says so).
   - `no-fallback`: no email method is in place yet; nothing was disconnected.
   - `email-not-verified`: verify the email first.
   - `UNLINK_REFUSED`: the server refused; the provider stays connected.
   - `UNLINK_UNCONFIRMED`: "We could not confirm the switch" and the account is refreshed; the card shows what the account has.
   - Any other failure: "Something went wrong. Please try again."
8. Busy states (re-authenticating, adding the password, mailing the link, disconnecting) show a spinner and cannot be dismissed.
9. Cancel before step 6 changes nothing that was already done. A password or link added earlier stays. The account then has two methods until the switch is finished. This is transient: copy says so only when it happened ("Your email sign-in was added. Finish the switch from Settings.").

## Reason

- A provider account has no app password; a reset action would do nothing for it.
- Adding the fallback first, then unlinking, means a failure at any step leaves the user able to sign in. The server also refuses to unlink the last method.
- Verified email first: a fallback to an address the user cannot read would lock them out.
- Re-authentication proves the person at the screen owns the account before a sign-in method changes.
- Naming the masked address lets the user spot a wrong address without exposing it.
- The card follows the signed-in user, so it is right after a sign-in change.
- The switch is hidden, not disabled, when the server endpoint is not configured, so a build without it shows the earlier hint.
