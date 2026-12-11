/**
 * workflows/user-data-export/lib/exportLink.ts
 * Download My Data (ADR-0011): ask the server for a short-lived link to one
 * JSON copy of the caller's account, consent records, Sighting metadata and
 * organization records. Photos are listed, not included. The request names
 * no account: the server reads it from the token, builds and stores the
 * copy, and answers a link that expires.
 *
 * This is the app's whole interface to the export: where the copy lives and
 * how the link is made stay on the server. A request that runs past
 * EXPORT_USER_DATA_TIMEOUT_MS is aborted and fails.
 */

import { authProvider } from '@/src/features/auth/lib'
import {
  EXPORT_USER_DATA_TIMEOUT_MS,
  EXPORT_USER_DATA_URL,
} from '@/src/shared/config/constants'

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
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  // Covers the token refresh too, which can stall on the network as well.
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('Download data timed out'))
    }, EXPORT_USER_DATA_TIMEOUT_MS)
  })
  try {
    return await Promise.race([fetchLink(url, controller.signal), deadline])
  } finally {
    clearTimeout(timer)
  }
}

async function fetchLink(
  url: string,
  signal: AbortSignal,
): Promise<ExportLink> {
  const token = await authProvider.getToken()
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: {} }),
    signal,
  })
  const body = (await response.json().catch(() => null)) as {
    result?: unknown
  } | null
  if (!response.ok || !isLink(body?.result)) {
    throw new Error(`Download data responded ${response.status}`)
  }
  return { url: body.result.url, expiresAt: body.result.expiresAt }
}
