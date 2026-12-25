---
name: router flow tests with xstate, four traps
description: Back handler, path generation, home route and shared consent requests in Jest flow tests
---

- `useBackHandler` subscribes on Android only: `jest.replaceProperty(Platform, 'OS', 'android')` and spy `BackHandler.addEventListener`.
- `getPathsFromEvents(events, { toState })` with `toState` matching the initial state throws "Cannot destructure property 'state'". Omit `toState`.
- `startOver`/`goHome` target `/(home-tabs)`: `renderRouter` routes need `'(home-tabs)/index'`.
- `accountConsent.ts` shares in-flight requests per uid across tests in a file. Advance fake timers in `afterEach`, then `cancelConsentRetries()`.
