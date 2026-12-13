/**
 * features/permissions/components/EmailSubscriptionRuntime.tsx
 * Mounts useEmailSyncRetry once, in AppProviders. Renders nothing.
 */

import { useEmailSyncRetry } from '@/src/features/permissions/hooks/useEmailSyncRetry'

export function EmailSubscriptionRuntime() {
  useEmailSyncRetry()
  return null
}
