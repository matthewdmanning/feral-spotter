/**
 * Slow flow tests run only under jest.slow.config.js (`npm run test:slow`).
 * A plain `jest` run (npm test, pre-push, CI) skips them: their first render
 * overruns Jest's 5 s limit under parallel load (#634).
 */
const runSlowTests =
  (globalThis as { RUN_SLOW_TESTS?: boolean }).RUN_SLOW_TESTS === true

export const describeSlow = runSlowTests ? describe : describe.skip
export const itSlow = runSlowTests ? it : it.skip
