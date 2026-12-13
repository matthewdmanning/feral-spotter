/**
 * Download My Data's link port (ADR-0011). The callable asks for a link to
 * the caller's live copy, or stores a new copy and links to it; where the
 * copy lives and how the link is made stay behind this port.
 *
 * A copy is kept for a day. Each request inside that day signs a fresh link
 * to the same copy, so a person has the whole day to download it without
 * the server building it again.
 */

export interface ExportLink {
  url: string
  /** ISO 8601. */
  expiresAt: string
}

/** How long a copy can be linked to after it is built. */
export const EXPORT_COPY_TTL_MS = 24 * 60 * 60 * 1000

/**
 * How long one link works, unless its copy expires first. `signBlob` keys
 * are guaranteed to verify for 12 hours after signing; past that a link can
 * stop working early.
 */
export const EXPORT_LINK_TTL_MS = 12 * 60 * 60 * 1000

/** A copy with less left than this gets no new link: a new copy is built. */
export const EXPORT_COPY_MIN_REMAINING_MS = 60 * 60 * 1000

/** A link to a copy that expires at `copyExpiresAt`, signed at `now`. */
export const linkExpiry = (now: Date, copyExpiresAt: Date): Date =>
  new Date(
    Math.min(now.getTime() + EXPORT_LINK_TTL_MS, copyExpiresAt.getTime()),
  )

export interface ExportLinkStore {
  /**
   * A fresh link to the caller's newest copy, if it has at least
   * EXPORT_COPY_MIN_REMAINING_MS left; null otherwise.
   */
  current(uid: string, now: Date): Promise<ExportLink | null>
  /** Store `body` for `uid`, kept EXPORT_COPY_TTL_MS, and link to it. */
  create(uid: string, body: string, now: Date): Promise<ExportLink>
  /** Erasure: delete every stored copy and record of `uid`. */
  deleteAll(uid: string): Promise<void>
}

/** `feralspotter-data-2026-12-01.json`, in UTC. */
export function exportFileName(now: Date): string {
  return `feralspotter-data-${now.toISOString().slice(0, 10)}.json`
}
