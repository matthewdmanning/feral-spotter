---
name: overriding src/shared/config/constants in a Jest test
description: getter-in-spread jest.mock factory fails; use plain values plus jest.replaceProperty on requireMock
---

A `jest.mock('@/src/shared/config/constants', () => ({ ...requireActual, get X() {...} }))` getter after a spread did not take effect (the spread's own `X: undefined` won). Use plain values in the factory, and change one per test with `jest.replaceProperty(jest.requireMock(path), 'X', undefined)`. `import * as constants` gives a babel interop copy, so replacing a property on it does not reach the code under test.

Context7 tools may be absent from ToolSearch; fall back to the installed `.d.ts` files (e.g. `node_modules/@react-native-firebase/auth/dist/typescript/lib/types/auth.d.ts`) and say so in the report.
