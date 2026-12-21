import { maskEmail } from '@/src/shared/utils/maskEmail'

describe('maskEmail', () => {
  it.each([
    ['jane@example.com', 'j***@example.com'],
    ['a@b.co', 'a***@b.co'],
  ])('%s → %s', (input, expected) => {
    expect(maskEmail(input)).toBe(expected)
  })
})
