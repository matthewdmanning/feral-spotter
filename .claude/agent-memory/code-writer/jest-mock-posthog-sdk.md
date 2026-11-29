---
name: mocking posthog-react-native in provider tests
description: a jest.mock of the SDK must spread requireActual, or posthogClient.ts fails to load
---

`src/shared/analytics/posthogClient.ts` does `class ConsentPostHog extends PostHog`. A test that mocks `posthog-react-native` (e.g. to fake `PostHogProvider`/`usePostHog` for AppProviders) must spread `jest.requireActual('posthog-react-native')` or the import throws "Super expression must either be null or a function". Fake SDK objects also need `reloadFeatureFlagsAsync` and `getFeatureFlagResult` (featureFlags.ts calls them). Mock-factory variables must be named `mock*`.

The SDK's `identify(newId)` sends the stored AnonymousId as `$anon_distinct_id`, so an identified device must `reset()` first (see syncPostHogIdentity).

The auto-mode classifier denied `eslint --fix $(git status | awk ...)` while another agent had dirty files; pass an explicit file list.
