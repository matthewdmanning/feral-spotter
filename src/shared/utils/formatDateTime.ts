/**
 * shared/utils/formatDateTime.ts
 * Pure date formatting utility — no React dependencies.
 *
 * Dates follow the device's region: the runtime's default locale sets the
 * order, separators and 12- or 24-hour clock. US English is the fallback
 * when the runtime has no locale. As in calendar and mail apps, the year
 * shows only for an earlier year. Explicit fields, not dateStyle, because
 * Hermes lacks dateStyle on older Android.
 */

import { commonCopy } from '@/src/shared/config/text'

/** Used only when the runtime cannot name the device's locale. */
const FALLBACK_LOCALE = 'en-US'

const DATE_FIELDS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
}
const TIME_FIELDS: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
}

/** A formatter in the device's locale, or in US English without one. */
function deviceFormat(options: Intl.DateTimeFormatOptions) {
  const device = new Intl.DateTimeFormat(undefined, options)
  return device.resolvedOptions().locale === 'und'
    ? new Intl.DateTimeFormat(FALLBACK_LOCALE, options)
    : device
}

/** One pair of formatters: with the year, and without it for this year. */
function datedFormats(options: Intl.DateTimeFormatOptions) {
  const { year: _year, ...withoutYear } = options
  return { full: deviceFormat(options), thisYear: deviceFormat(withoutYear) }
}

const DATE_FMT = datedFormats(DATE_FIELDS)
const DATE_TIME_FMT = datedFormats({ ...DATE_FIELDS, ...TIME_FIELDS })
const TIME_FMT = deviceFormat(TIME_FIELDS)

/**
 * An ISO string, epoch milliseconds or a Date. Callers pass what they hold:
 * converting first (`toISOString()`) throws on an invalid date before the
 * guard below can catch it.
 */
export type DateInput = string | number | Date

// Intl throws a RangeError on an invalid date; one bad row must not take
// down the whole Reports list.
function parse(value: DateInput): Date | null {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * The casual form calendar and mail apps use: the year only when it is not
 * this year. `now` is a parameter so tests can fix the clock.
 */
function formatDated(
  formats: ReturnType<typeof datedFormats>,
  value: DateInput,
  now: Date,
): string {
  const d = parse(value)
  if (!d) return commonCopy.unknownTime
  const fmt =
    d.getFullYear() === now.getFullYear() ? formats.thisYear : formats.full
  return fmt.format(d)
}

/** Date and time in one string, joined as the locale joins them. */
export const formatDateTime = (value: DateInput, now = new Date()): string =>
  formatDated(DATE_TIME_FMT, value, now)

/** The date alone: "Dec 5" this year, "Dec 5, 2025" before, in the US. */
export const formatDate = (value: DateInput, now = new Date()): string =>
  formatDated(DATE_FMT, value, now)

/** The time alone, such as "3:04 PM" in the US. */
export const formatTime = (value: DateInput): string => {
  const d = parse(value)
  return d ? TIME_FMT.format(d) : commonCopy.unknownTime
}
