/**
 * workflows/user-data-export/lib/exportLink.ts
 * Download My Data (ADR-0010): ask the server for a short-lived link to one
 * JSON copy of the caller's account, consent records, Sighting metadata and
 * organization records. Photos are listed, not included. The request names
 * no account: the server reads it from the token, builds and stores the
 * copy, and answers a link that expires.
 *
 * This is the app's whole interface to the export: where the copy lives and
 * how the link is made stay on the server.
 */

import { authProvider } from '@/src/features/auth/lib'
import { EXPORT_USER_DATA_URL } from '@/src/shared/config/constants'

export interface ExportLink {
  url: string
  /** ISO 8601. */
  expiresAt: string
}

/** Ask the server for a download link to the caller's data copy. */
export type RequestExportLink = () => Promise<ExportLink>

const isLink = (value: unknown): value is ExportLink => {
  const link = value as Partial<ExportLink> | null
  return (
    typeof link?.url === 'string' &&
    /^https?:\/\//.test(link.url) &&
    typeof link.expiresAt === 'string'
  )
}

/** The callable protocol, spoken directly, like `unlinkProviderOnServer`. */
export const requestExportLink: RequestExportLink = async () => {
  const url = EXPORT_USER_DATA_URL
  if (!url) throw new Error('EXPORT_USER_DATA_URL is not set')
  const token = await authProvider.getToken()
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: {} }),
  })
  const body = (await response.json().catch(() => null)) as {
    result?: unknown
  } | null
  if (!response.ok || !isLink(body?.result)) {
    throw new Error(`Download data responded ${response.status}`)
  }
  return { url: body.result.url, expiresAt: body.result.expiresAt }
}
