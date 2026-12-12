/**
 * shared/utils/formatDateTime.ts
 * Pure date formatting utility — no React dependencies.
 *
 * Dates follow the device's region: the runtime's default locale sets the
 * order, separators and 12- or 24-hour clock. US English is the fallback
 * when the runtime has no locale. Explicit fields, not dateStyle, because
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

const DATE_FMT = deviceFormat(DATE_FIELDS)
const TIME_FMT = deviceFormat(TIME_FIELDS)
const DATE_TIME_FMT = deviceFormat({ ...DATE_FIELDS, ...TIME_FIELDS })

// Intl throws a RangeError on an invalid date; one bad row must not take
// down the whole Reports list.
function parse(iso: string): Date | null {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

function format(fmt: Intl.DateTimeFormat, iso: string): string {
  const d = parse(iso)
  return d ? fmt.format(d) : commonCopy.unknownTime
}

/** Date and time in one string, joined as the locale joins them. */
export const formatDateTime = (iso: string): string =>
  format(DATE_TIME_FMT, iso)

/** The date alone, such as "Dec 5, 2026" in the US. */
export const formatDate = (iso: string): string => format(DATE_FMT, iso)

/** The time alone, such as "3:04 PM" in the US. */
export const formatTime = (iso: string): string => format(TIME_FMT, iso)
