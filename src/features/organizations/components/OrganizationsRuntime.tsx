/**
 * features/organizations/components/OrganizationsRuntime.tsx
 * Mounts useOrganizationsRefresh once, in AppProviders. Renders nothing.
 */

import { useOrganizationsRefresh } from '@/src/features/organizations/hooks/useOrganizationsRefresh'

export function OrganizationsRuntime() {
  useOrganizationsRefresh()
  return null
}
