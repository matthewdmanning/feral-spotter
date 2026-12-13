import { formatDate, formatDateTime } from '@/src/shared/utils/formatDateTime'

// The words follow the machine's locale, so only the year rule is checked.
const now = new Date('2026-12-12T09:00:00')

it.each([formatDate, formatDateTime])(
  'leaves the year off this year and shows it for an earlier one (%#)',
  (format) => {
    expect(format('2026-12-05T15:04:00', now)).not.toContain('2026')
    expect(format('2025-12-05T15:04:00', now)).toContain('2025')
  },
)
