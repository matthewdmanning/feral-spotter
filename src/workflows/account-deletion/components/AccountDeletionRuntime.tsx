/**
 * workflows/account-deletion/components/AccountDeletionRuntime.tsx
 * Mounts useResumePendingDeletion once, in AppProviders. Renders nothing.
 */

import { useResumePendingDeletion } from '@/src/workflows/account-deletion/hooks/useResumePendingDeletion'

export function AccountDeletionRuntime() {
  useResumePendingDeletion()
  return null
}
