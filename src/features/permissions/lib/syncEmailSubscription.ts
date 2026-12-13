import {
  EMAIL_SYNC_TIMEOUT_MS,
  EMAIL_SYNC_URL,
} from '@/src/shared/config/constants'
import { withDeadline } from '@/src/shared/lib/deadline'
import { authProvider } from '@/src/features/auth/lib'

/**
 * Tell the backend to subscribe or unsubscribe the signed-in user's address.
 * The backend picks the mailing-list service and reads the address from the ID
 * token, so the app holds no service key and names no address.
 *
 * `freshToken` refreshes the ID token first: a cached one may predate a
 * newly verified address and carry no email claim. Past
 * EMAIL_SYNC_TIMEOUT_MS the call is aborted and rejects with no `status`,
 * which the queue treats as worth one retry.
 */
export async function syncEmailSubscription(
  subscribed: boolean,
  { freshToken = false }: { freshToken?: boolean } = {},
): Promise<void> {
  const url = EMAIL_SYNC_URL
  if (!url) return
  const response = await withDeadline(
    EMAIL_SYNC_TIMEOUT_MS,
    () => new Error('Email sync timed out'),
    async (signal) =>
      fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await authProvider.getToken(freshToken)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ subscribed }),
        signal,
      }),
  )
  if (!response.ok) {
    const error = new Error(`Email sync responded ${response.status}`)
    Object.assign(error, { status: response.status })
    throw error
  }
}
