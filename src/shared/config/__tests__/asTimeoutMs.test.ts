import { asTimeoutMs } from '@/src/shared/config/constants'

/**
 * A timeout set in the build environment is text. A typo there must not
 * reach `setTimeout`: NaN, zero or a value past the timer's limit fires at
 * once, so every request would fail before the server could answer.
 */

it.each([
  ['15000', 15_000],
  ['2147483647', 2_147_483_647],
])('%s is used as given', (value, expected) => {
  expect(asTimeoutMs(value, 60_000)).toBe(expected)
})

it.each([undefined, '', '60s', '0', '-1', '1.5', '2147483648'])(
  '%p falls back to the default',
  (value) => {
    expect(asTimeoutMs(value, 60_000)).toBe(60_000)
  },
)
