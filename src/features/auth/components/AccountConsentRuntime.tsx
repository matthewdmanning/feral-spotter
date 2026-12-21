/**
 * features/auth/components/AccountConsentRuntime.tsx
 * Mounts useAccountConsentSync once, in AppProviders. Renders nothing.
 */

import { useAccountConsentSync } from '@/src/features/auth/hooks/useAccountConsentSync'

export function AccountConsentRuntime() {
  useAccountConsentSync()
  return null
}
