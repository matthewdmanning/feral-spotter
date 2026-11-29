---
name: lint-set-state-in-effect
description: react-hooks/set-state-in-effect follows called functions; app.config.js env must be read at call time for tests
---

`npm run lint` (React Compiler rule `react-hooks/set-state-in-effect`) flags an effect that calls a function which sets state, even an async one. Derive state in render instead, or defer the call with `queueMicrotask`.
In `app.config.js`, read `process.env` inside a function (like `isReleaseCandidate()`), not at module top: `__tests__/appConfig.test.ts` sets env after `require`.
In a Jest `jest.mock` factory, `{...requireActual, get X(){}}` freezes the getter at spread time; use `Object.defineProperty({...actual}, 'X', {get})`.
Context7 MCP was not connected in one run; WebFetch of firebase.google.com / docs.expo.dev worked.
