import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { authProvider } from '@/src/features/auth/lib'
import { ORGANIZATION_REQUEST_TIMEOUT_MS } from '@/src/shared/config/constants'
import { organizationCopy } from '@/src/shared/config/text'
import { postJson } from '@/src/shared/lib/callable'
import { withDeadline } from '@/src/shared/lib/deadline'
import {
  ORGANIZATIONS_MOCK_URL,
  organizationsMockEnabled,
  organizationsMockFetch,
} from '@/src/features/organizations/lib/organizationsMock'

export class OrganizationSyncError extends Error {
  constructor(readonly status: number) {
    super(organizationErrorMessageForStatus(status))
  }
  get requiresConfirmation(): boolean {
    return this.status === 409
  }
  get retryable(): boolean {
    return [0, 408, 429, 502, 503, 504].includes(this.status)
  }
}
function organizationErrorMessageForStatus(status: number): string {
  const errors = organizationCopy.errors
  switch (status) {
    case 400:
      return errors.invalid
    case 401:
      return errors.sessionExpired
    case 403:
      return errors.accessLost
    case 404:
      return errors.unavailable
    case 409:
      return errors.changed
    case 408:
      return errors.timedOut
    case 429:
      return errors.limit
    case 502:
    case 503:
    case 504:
      return errors.serviceUnavailable
    default:
      return errors.connection
  }
}
export const organizationErrorMessage = (error: unknown): string =>
  error instanceof OrganizationSyncError
    ? error.message
    : organizationCopy.errors.unexpected
/** The account can no longer see this data; a temporary failure is not this. */
export const isAccessLost = (error: unknown) =>
  error instanceof OrganizationSyncError &&
  [401, 403, 404].includes(error.status)
export const isRequestCancelled = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError'
function cancelled() {
  return Object.assign(new Error('Request cancelled'), { name: 'AbortError' })
}
function assertAccount(expectedUid: string | undefined) {
  if (!expectedUid || useAuthStore.getState().user?.uid !== expectedUid)
    throw cancelled()
}

/** Bounded requests; reads may be cancelled, while writes retain their idempotent server outcome. */
export async function organizationRequest<T>(
  body: Record<string, unknown>,
  expectedUid = useAuthStore.getState().user?.uid,
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  // A development build may answer from the in-app mock instead of the network.
  const mock = organizationsMockEnabled() ? organizationsMockFetch() : null
  const apiUrl = mock
    ? ORGANIZATIONS_MOCK_URL
    : process.env.EXPO_PUBLIC_ORGANIZATIONS_API_URL
  const send = mock ?? fetch
  if (!apiUrl) throw new OrganizationSyncError(503)
  assertAccount(expectedUid)
  const signal = options.signal
  if (signal?.aborted) throw cancelled()
  try {
    // One deadline for the token lookup and the request together.
    return await withDeadline(
      ORGANIZATION_REQUEST_TIMEOUT_MS,
      () => new OrganizationSyncError(408),
      async (aborted) => {
        const token = await authProvider.getToken()
        assertAccount(expectedUid)
        if (aborted.aborted) throw cancelled()
        const response = await postJson(apiUrl, token, body, aborted, send)
        assertAccount(expectedUid)
        if (!response.ok) throw new OrganizationSyncError(response.status)
        const result = (await response.json()) as T
        assertAccount(expectedUid)
        if (aborted.aborted) throw cancelled()
        return result
      },
      { signal },
    )
  } catch (error) {
    if (error instanceof OrganizationSyncError) throw error
    if (signal?.aborted || isRequestCancelled(error)) throw cancelled()
    throw new OrganizationSyncError(0)
  }
}
