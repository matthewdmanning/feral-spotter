/**
 * Download My Data's link port (ADR-0010). The callable asks for the
 * caller's live link or stores a new copy behind one; where the copy lives
 * and how the link is made stay behind this port.
 */

export interface ExportLink {
  url: string
  /** ISO 8601. */
  expiresAt: string
}

/** How long a link works. Under 12 hours: `signBlob` keys rotate. */
export const EXPORT_LINK_TTL_MS = 60 * 60 * 1000

/** A link with less left than this is not handed out again. */
export const EXPORT_LINK_MIN_REMAINING_MS = 10 * 60 * 1000

export interface ExportLinkStore {
  /** The caller's link with at least the minimum time left, or null. */
  current(uid: string, now: Date): Promise<ExportLink | null>
  /** Store `body` for `uid` and return a link to it. */
  create(uid: string, body: string, now: Date): Promise<ExportLink>
  /** Erasure: delete every stored copy and record of `uid`. */
  deleteAll(uid: string): Promise<void>
}

/** `feralspotter-data-2026-12-01.json`, in UTC. */
export function exportFileName(now: Date): string {
  return `feralspotter-data-${now.toISOString().slice(0, 10)}.json`
}
