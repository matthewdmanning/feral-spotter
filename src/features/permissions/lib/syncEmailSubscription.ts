import { EMAIL_SYNC_URL } from '@/src/shared/config/constants'
import { authProvider } from '@/src/features/auth/lib'

/**
 * Tell the backend to subscribe or unsubscribe the signed-in user's address.
 * The backend picks the mailing-list service and reads the address from the ID
 * token, so the app holds no service key and names no address.
 *
 * `freshToken` refreshes the ID token first: a cached one may predate a
 * newly verified address and carry no email claim.
 */
export async function syncEmailSubscription(
  subscribed: boolean,
  { freshToken = false }: { freshToken?: boolean } = {},
): Promise<void> {
  if (!EMAIL_SYNC_URL) return
  const response = await fetch(EMAIL_SYNC_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await authProvider.getToken(freshToken)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ subscribed }),
  })
  if (!response.ok) {
    const error = new Error(`Email sync responded ${response.status}`)
    Object.assign(error, { status: response.status })
    throw error
  }
}
