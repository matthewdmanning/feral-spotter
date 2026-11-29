# Settings: sign-in method and account action

**Scope:** feature
**Issues/spec:** #400; decision record `docs/agents/ui-ux/decision-records/sign-in-method.md`
**Date:** 2026-11-29
**Branch/PR:** `feat/537-delete-sightings`, #539 (with #537)

## Scope

**In scope:**

- [x] Settings shows the account's sign-in method.
- [x] Password accounts get Reset Password.
- [x] Provider accounts get no unlink.

**Out of scope / not addressed:**

- Linking a second sign-in method (owner: one method per account).
- The legacy device password: `hasPassword` no longer exists in `src/`.

## Intent

**Purpose:** The user sees how they sign in, and gets only the action that fits it.

## Design decisions and reasoning

### No unlink for provider accounts

- **Decision:** A provider account sees "Signed in with <Provider>" and no unlink. With account deletion on, a hint says to delete the account to disconnect.
- **Reason:** One sign-in method per account, so unlinking it would lock the user out. Common practice blocks unlinking the last method.
- **Affected journey/state:** Settings, signed in.

### Reset sends to the account's own address

- **Decision:** `IAuthProvider.sendPasswordReset()` takes no address. It rejects `NOT_SIGNED_IN`, `NOT_PASSWORD_ACCOUNT` or `NO_EMAIL`. Firebase errors propagate.
- **Reason:** A reset can never be aimed at another address from this screen.
- **Affected journey/state:** Settings → Sign-In → Reset Password.

## What shipped

- `src/features/auth/lib/IAuthProvider.ts`, `firebaseAuthProvider.ts` (`sendPasswordResetEmail`, shared `signInMethodOf`), dev stub in `index.ts`, `__mocks__/@react-native-firebase/auth.js`.
- `src/features/auth/hooks/usePasswordReset.ts`: confirm, busy, result; method follows the auth store's user.
- `src/features/settings/screens/settings/PasswordResetDialog.tsx`: confirm with the masked address; not dismissible while sending.
- Settings "Sign-In" card above Your Data (signed in only). Copy in `settingsCopy` and `authCopy` (`providerName*`, reset messages).

## Tests

- `src/features/auth/lib/__tests__/firebaseAuthProvider.test.ts`: sends to the current user's email; each rejection sends nothing.
- `src/features/settings/screens/settings/__tests__/flow.signInMethod.test.tsx`: password status and reset; masked address; one send and "Check your email"; cancel sends nothing; failure message; each provider shows its name, no reset, no unlink; hint only with `DELETE_ACCOUNT_URL`; signed out shows no card.

## Verification

Root typecheck, full jest, ESLint 0 errors. Not run: a device, real reset email delivery.
