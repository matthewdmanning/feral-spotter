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

## 2026-11-29 — extension (switch to email sign-in)

**Purpose:** Owner guidance: a provider account may unlink once a fallback exists. Never sever the last method; enforce it in the backend; step-up re-auth; verified email first. Firebase has no native passkeys or email codes.
**Change:**

- Server: `functions/src/auth/unlinkSignInProvider.ts` callable. Order: auth, provider id, sign-in ≤ 5 min (`requires-recent-login`), a `password` provider read from Admin `getUser` (`no-fallback`), already-unlinked → success, verified email (`email-not-verified`), then `providersToUnlink`.
- Auth lib: `signInMethods`, `emailVerified`, `linkPassword`, `sendSignInLink` (`ActionCodeSettings` with `handleCodeInApp`, Android package, `linkDomain`), `isSignInLink`, `completeSignInLink` (links when signed in, email must match; signs in otherwise), `refreshUser`, `setDisplayName`; `unlinkProviderOnServer`.
- Settings: "Switch to Email Sign-In" (with `EXPO_PUBLIC_UNLINK_PROVIDER_URL`). Gates: email present and verified. Choice: password, or sign-in link (with `EXPO_PUBLIC_EMAIL_LINK_URL`). Re-auth, add the fallback, then the server unlinks. A pending switch persists per uid and resumes at "Finish Switch". `useProviderSwitch`, `ProviderSwitchDialog`.
- Email-link sign-in: sign-in screen "Email Me a Sign-In Link" (same message for every address). `+native-intent.ts` routes only https `EXPO_PUBLIC_EMAIL_LINK_DOMAIN` + `/__/auth/links` to `/email-link`; the app scheme is refused. The screen completes only after device consent; a new account gets a name step; signed-in users return to Settings. `app.config.js` adds the Android intent filter and iOS associated domain only when the domain is set.
- Records: `sign-in-method.md`, `email-link-sign-in.md`.

**Tests:** functions unit and Auth emulator (`unlinkSignInProvider`); `firebaseAuthProvider.emailLink`, `unlinkProvider`, `nativeIntent`, `appConfig`, `flow.providerSwitch`, `flow.emailLink`, `SignInEmailLink`, `flow.signInMethod`.
**Verification:** root typecheck, jest 863/863, ESLint 0 errors; functions jest 178/178; emulator lane 60/60. Not run: device, real email delivery, App Link verification.
**Known gaps:** a modified client can still call the SDK `unlink` itself. A user who quits at the new-account name step stays nameless. iOS needs `ios.bundleIdentifier` in `app.json`. Out-of-repo setup: enable Email link sign-in, authorized domain, Hosting link domain, Android SHA-256 fingerprints, Apple Team ID.

## 2026-11-29 — fix (nameless accounts)

**Purpose:** A new account from an email sign-in link that quit at its name step stayed nameless; Apple can also return no name. Nameless accounts cannot join an organization.
**Change:** A shared, resumable `/account-name` step comes before the consent steps for any signed-in account with a missing or blank `displayName`. `nextFirstRunRoute` (`features/auth/lib/firstRunRoute.ts`) puts it first; sign-in, Registration, the email link, device-consent re-accept and `useEntryGate` (pushed over Home, never blocking it) use it. Saving trims, refuses blank, caps at `MEMBER_NAME_MAX_LENGTH`, and calls `setDisplayName`. The email-link screen's own name phase is removed. Records: `first-run-flow-order.md`, `email-link-sign-in.md`. Tests: `flow.accountName`, `firstRunRoute`, `useEntryGate.model`, `consentFlow`, `flow.emailLink`.

## 2026-11-29 — fix (lost sign-in methods)

**Purpose:** Firebase lets a client unlink its last provider, and no hook blocks it. Enforce "every account keeps a sign-in method" on the server by repair.
**Change:** Firestore `signInMethods/{uid}` records the account's federated providers and email; written after the tester claim at every sign-in (best effort, never denies) and after `unlinkSignInProvider`. Scheduled `restoreSignInMethods` (every 10 minutes) repairs enabled users with no provider: current email → unknown random password; else re-link the first recorded provider; else recorded email → password; else a uid-only warning. Healthy and disabled users are untouched. Account erasure deletes the record; Delete My Data keeps it; rules deny clients. On the Auth emulator, unlinking `password` clears the user's email, which is why the email is recorded. Tests: `restoreSignInMethods` (unit and emulator), `signInMethods`, `unlinkSignInProvider`, `index`, `eraseAccount`, rules.
**Known limits:** repair lands within 10 minutes, not at once. `linkWithCredential` fires no blocking function, so a newly linked provider is recorded at the next sign-in or unlink. A stale recorded email is used only when no provider can be re-linked.

## 2026-11-29 — fix (PR #539 review)

**Purpose:** A review at `b19c4641` reported concurrency and access findings. Each was checked against the code; the real ones are fixed here.
**Change:**

- Delete My Data deletes only the fenced Submissions and their backups (`submissionPrefix(uid, id)`, per-ID backup files and records), never the whole uid folder, so a Sighting admitted after the fence survives. Emulator test fails before, passes after.
- `deleteUserData` advances the analytics epoch before erasing the earlier ids. The app keeps analytics shut after any failure once the request was sent, until the server's choices are read again.
- `AccountConsentRuntime` re-reads the account's choices (epoch included) on every return to the foreground and every 15 minutes in front.
- The sign-in record write is bounded to 1.5 s inside the Auth blocking deadline.
- Email links need both `EMAIL_LINK_URL` and `EMAIL_LINK_DOMAIN` (`EMAIL_LINK_ENABLED`).
- The deletion password step offers "No password? Email me a link to set one" for email-link accounts.
- The lost-answer copy no longer claims a server refresh; `isSignInLink` returns false on a malformed link.

**Not changed (answered on the PR):** the recovery sweep's recorded-email branch and its password write, the ledger re-read on a just-replaced generation, and an erasure tombstone for the sign-in record. Each needs a sub-second or same-seconds overlap of separate actions; no code is added for such races. See the PR comment.
**Verification:** root typecheck, jest 881/881, ESLint 0 errors; functions jest 202/202; emulator lane 65/65; rules 37/37.

## 2026-11-29 — refactor (drop email sign-in links)

**Purpose:** Owner decision: the app will not use email sign-in links. Email verification replaces them where they were needed.
**Change:** Removed passwordless email-link sign-in: the sign-in screen button, the `/email-link` route and screen, the `+native-intent.ts` allowlist (back to every path → Home), the App Link / associated domain in `app.config.js`, `EMAIL_LINK_*` constants and variables, and `sendSignInLink` / `isSignInLink` / `completeSignInLink`. The provider switch is password-only; an unverified email gets "Verify your email first" with "Send Verification Email" (`IAuthProvider.sendEmailVerification`, Firebase `sendEmailVerification`), and the account is re-read before the check. The deletion step's "No password?" option is now "Forgot your password? Email me a reset link". The name step stays for Apple accounts. Decision record `email-link-sign-in.md` removed; `sign-in-method.md`, `first-run-flow-order.md`, `account-deletion.md`, `user-data-deletion.md`, `backend.md`, `builds.md` updated.

## 2026-11-29 — refactor (remove the sign-in method repair sweep)

**Purpose:** The sweep guarded against a modified client stripping its own account's last sign-in method: only the account owner can do that, only with a modified app, and an account that keeps its email can already recover with Firebase's own password reset. Its recorded-email fallback added a stale-email risk that Firebase's reset avoids by using only the account's current email.
**Change:** Removed `restoreSignInMethods`, the `signInMethods/{uid}` record (sign-in hook write, post-unlink write, erasure step), their rules test and docs. `gateTesterAllowlist` is the tester claim only again. The `unlinkSignInProvider` server check stays.

## 2026-11-30 — fix (leave cleared Submission)

**Purpose:** NAV-1 found that Delete My Data could discard a draft while leaving its Submission screens under Settings.
**Change:** after a successful draft discard, the deletion hook returns Home, including when device-list cleanup reports a separate failure. A refused discard keeps the existing partial-cleanup message and does not navigate. See [Settings](2026-11-30-reorg-settings.md).

**Test:** `flow.userDataDeletion.test.tsx` checks navigation on success and its absence after a refused discard; focused Jest passed. Stack behavior on a device remains unverified.
