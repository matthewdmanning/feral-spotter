---
topic: email-link-sign-in
status: active
last_reviewed: 2026-11-29
governs:
  - src/features/auth/screens/sign-in/index.tsx
  - src/features/auth/screens/email-link/index.tsx
  - src/features/auth/screens/account-name/index.tsx
  - src/features/auth/hooks/useSendSignInLink.ts
  - src/features/auth/hooks/useEmailLinkCompletion.ts
  - src/app/+native-intent.ts
derives_from: ['#400']
---

# Email Link Sign-In Design Decision

## Context

- Sign-in / `SignInScreen`: an "Email Me a Sign-In Link" button, shown only when the build has a sign-in link page configured.
- Sign-in link screen / `EmailLinkScreen`: opens when the user follows the emailed link. It shows one message at a time.
- The same link also serves an account that switched from a provider to email sign-in: it is followed while signed in.

## Design Specifications

- "Email Me a Sign-In Link" is a secondary button under "Sign in". It uses the address typed in the Email field.
- Without a configured link page the button is not shown.
- An address that is not an email shows "Enter a valid email address" and sends nothing.
- Sending shows "Check your email" and "We sent a sign-in link to <masked address>." The message is the same for every address; it never says whether an account exists.
- A failed send shows "Could not send the sign-in link".
- Following the link opens the sign-in link screen. While it signs the user in, it shows "Signing you in".
- A signed-out user who completes the link continues exactly as after Sign-in: the first unanswered consent step, then Home.
- A new account is first asked "What is your name?" with a Name field and "Continue", then continues as above. A blank name is refused with "Missing name". The question is the shared account name step (`/account-name`), not a screen of the link page (2026-11-29; see first-run-flow-order). If the user quits there, the step resumes at the next launch.
- A signed-in user who completes the link returns to Settings.
- The link opened on a device that did not send it asks "Confirm your email" with an Email field and "Continue".
- An address that does not match the link shows "Different email address" with "Try Another Address" and a way out.
- An expired, used or malformed link shows "This link no longer works" with "Go to Sign In" (signed out) or "Back to Settings" (signed in).
- A link that fails for lack of a connection shows "Could not sign you in" with "Try Again" and a way out.
- A device that has not accepted the data-collection disclosure never signs in from a link: the user is sent Home, where the first-run flow starts, and told "Finish setup first".
- Only the https link on the configured link domain opens the sign-in link screen. Every other link the OS opens still lands on Home.

## Reason

- Some users have no password and no provider; a link in their inbox is the way in.
- A link must not skip consent: the disclosure comes before any account exists.
- A link opened on another device is common, so the screen asks for the address instead of failing.
- A new account has no name, and Registration asks for one; a link account is asked the same way. A nameless account cannot join an organization, so the question must survive quitting the app: it is a resumable step, not a phase of the link page.
- An identical message for every address keeps the screen from revealing which addresses have accounts.
- The app scheme can be opened by any app, so a link there could sign the user into an account they did not choose.
