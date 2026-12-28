// Opt-in run that adds the slow flow tests a plain `jest` run skips
// (src/test-utils/slowTests.ts). Run: npm run test:slow -- [paths]
const base = require('./jest.config')

module.exports = {
  ...base,
  globals: { ...base.globals, RUN_SLOW_TESTS: true },
  testTimeout: 60000,
}
