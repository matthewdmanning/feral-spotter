/**
 * shared/utils/formatDateTime.ts
 * Pure date formatting utility — no React dependencies.
 */

import { commonCopy } from '@/src/shared/config/text'

const MONTH_FMT = new Intl.DateTimeFormat('en-US', { month: 'short' })
const TIME_FMT = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

// Intl throws a RangeError on an invalid date; one bad row must not take
// down the whole Reports list.
function parse(iso: string): Date | null {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

function dateOf(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0')
  return `${MONTH_FMT.format(d)} ${day} ${d.getFullYear()}`
}

/**
 * Formats an ISO datetime string as "Mon DD YYYY     HH:MM AM/PM"
 * (multiple spaces serve as a visual tab between date and time).
 */
export function formatDateTime(iso: string): string {
  const d = parse(iso)
  if (!d) return commonCopy.unknownTime
  return `${dateOf(d)}     ${TIME_FMT.format(d)}`
}

/** "Mon DD YYYY". */
export function formatDate(iso: string): string {
  const d = parse(iso)
  return d ? dateOf(d) : commonCopy.unknownTime
}

/** "HH:MM AM/PM". */
export function formatTime(iso: string): string {
  const d = parse(iso)
  return d ? TIME_FMT.format(d) : commonCopy.unknownTime
}

/** "Mon DD YYYY, HH:MM AM/PM", for a date inside a sentence. */
export function formatInlineDateTime(iso: string): string {
  return formatDateTime(iso).replace(/\s{2,}/, ', ')
}
