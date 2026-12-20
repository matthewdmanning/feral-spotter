/**
 * workflows/user-data-export/lib/exportLink.ts
 * Download My Data (ADR-0011): ask the server for a link to one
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
import { postCallable } from '@/src/shared/lib/callable'
import { withDeadline } from '@/src/shared/lib/deadline'

export interface ExportLink {
  url: string
  /** ISO 8601. */
  expiresAt: string
}

/** Ask the server for a download link to the caller's data copy. */
export type RequestExportLink = (signal?: AbortSignal) => Promise<ExportLink>

/** Production links are https. Only a dev build may use the emulator's http. */
const LINK_SCHEME = __DEV__ ? /^https?:\/\// : /^https:\/\//

const isLink = (value: unknown): value is ExportLink => {
  const link = value as Partial<ExportLink> | null
  return (
    typeof link?.url === 'string' &&
    LINK_SCHEME.test(link.url) &&
    typeof link.expiresAt === 'string'
  )
}

/**
 * The callable protocol, through the shared transport. `signal` lets the
 * caller give up too, as when the person leaves the page.
 */
export const requestExportLink: RequestExportLink = async (signal) => {
  const url = EXPORT_USER_DATA_URL
  if (!url) throw new Error('EXPORT_USER_DATA_URL is not set')
  return withDeadline(
    EXPORT_USER_DATA_TIMEOUT_MS,
    () => new Error('Download data timed out'),
    async (aborted) => {
      // Covers the token refresh too, which can stall on the network.
      const token = await authProvider.getToken()
      const { response, body } = await postCallable<unknown>(
        url,
        token,
        {},
        aborted,
      )
      if (!response.ok || !isLink(body?.result)) {
        throw new Error(`Download data responded ${response.status}`)
      }
      return { url: body.result.url, expiresAt: body.result.expiresAt }
    },
    { signal },
  )
}
