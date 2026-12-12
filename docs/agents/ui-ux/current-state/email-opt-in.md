---
topic: email-opt-in
status: active
last_reviewed: 2026-11-30
governs:
  - src/features/settings/hooks/useCommunications.ts
  - src/features/auth/hooks/useChangeEmail.ts
  - src/features/permissions/hooks/useEmailSyncRetry.ts
  - src/features/permissions/components/EmailSubscriptionRuntime.tsx
  - src/features/permissions/screens/email-opt-in/index.tsx
  - src/features/settings/screens/settings/index.tsx
  - src/shared/consent/useConsentStore.ts
derives_from: []
---

# Email Opt-In Design Decision

## Context

- First-run chain: sign-in or register, then `email-opt-in`, then `analytics-consent`.
- Settings has a "Communications" card. It shows the account address, or an email field when the account has none.

## Design Specifications

- The email opt-in screen comes before the analytics screen.
- The checkbox starts unchecked. Continue without a choice means "no".
- The choice never blocks the app. There is no decline warning.
- The screen has no header and no back gesture. It leaves with `router.replace`.
- With an address, the card shows the address in body text. Below it, an "Email Updates" row has one trailing compact button.
  - Not subscribed: "Subscribe", secondary style.
  - Subscribed: "Unsubscribe", ghost style, same size. It revokes the opt-in; the address leaves the mailing list. The account address stays.
  - A press applies at once. It does not wait for Save. No On/Off status line; the button names the next action.
- Without an address, an "Email" field takes the address's place, with one full-width secondary button.
  - The button is "Subscribe" while Email Updates are offered and not chosen; otherwise "Add Email".
  - The button proceeds only with a valid address. Both send a verification link; Subscribe also records the opt-in.
  - Subscribe completes once the user follows the link; no second step is asked.
  - Validation: no error while first typing. A non-empty invalid value errors on leaving the field. A press errors on any invalid value, empty included. Once shown, the error updates on each keystroke. The button stays enabled. The typed value is kept.
  - The error sits under the field; the field edge turns the danger color.
  - After a link is sent, the field is replaced by "Verification sent to {email}" and a "Use a Different Email" text button, which brings the field back.
- Every button in the card uses the same style family as the rest of Settings. No filled primary button.
- The screen shows the account address masked, for example `j***@example.com`.
- A user who already chose is not asked again after sign-in.
- Android hardware Back does nothing on this screen or the analytics step (2026-11-02).
- A signed-in user with an unanswered step (app killed mid-chain, or signed in before the step shipped) is shown that step over Home (2026-11-02). Home opens first and never waits for the step; the step is pushed over it once the account's answers are refreshed, and its last screen pops back (2026-11-28).
- Copy states that email goes to the address on the account. It states that the user can turn it off in Settings.

## Reason

- Email is an opt-in. The user must take an affirmative step.
- The user must be able to reverse the choice in one place, at any time.
- Asking before analytics keeps the two choices separate and in a fixed order.
- The button names the next action, so a status line would repeat it.
- Unsubscribe is rare; it keeps its place but carries less weight.
- An empty field after sending would read as a lost request; naming the address confirms it and allows a fix.
- Errors wait for the user to finish typing, then guide them to a fix as they type.
