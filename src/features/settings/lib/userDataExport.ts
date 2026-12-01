/**
 * features/settings/lib/userDataExport.ts
 * Download My Data: ask the server for one JSON copy of the caller's
 * account, consent records, Sighting metadata and organization records.
 * Photos are listed, not sent. The request names no account: the server
 * reads it from the token.
 *
 * Speaks the callable protocol directly, like `unlinkProviderOnServer`:
 * settings may not import the workflows' `callDeletionCallable`.
 */

import { authProvider } from '@/src/features/auth/lib'
import { EXPORT_USER_DATA_URL } from '@/src/shared/config/constants'

/** The export as a file's text, pretty-printed for a person to read. */
export async function fetchUserDataExport(
  signal?: AbortSignal,
): Promise<string> {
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
    signal,
  })
  const body = (await response.json().catch(() => null)) as {
    result?: { formatVersion?: unknown }
  } | null
  if (!response.ok || typeof body?.result?.formatVersion !== 'number') {
    throw new Error(`Download data responded ${response.status}`)
  }
  return JSON.stringify(body.result, null, 2)
}

/** `feralspotter-data-2026-11-30.json`, in the device's local date. */
export function exportFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `feralspotter-data-${date}.json`
}
