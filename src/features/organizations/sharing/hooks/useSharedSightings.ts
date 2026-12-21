import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { useOrganizationPager } from '@/src/features/organizations/hooks/useOrganizationPager'
import type { SharedSighting } from '@/src/shared/types/Organizations'
export type { SharedSighting }

export function useSharedSightings(organizationId: string) {
  const enabled = useOrganizationsFlag((s) => s.enabled)
  const query = useOrganizationPager<SharedSighting>({
    action: 'sharedSightings',
    organizationId,
    itemsKey: 'sightings',
    enabled,
  })
  const sightings = [...new Map(query.items.map((s) => [s.id, s])).values()]
  return {
    ...query,
    sightings,
    /** Loaded and online with nothing to show: the "no sightings" state. */
    isEmpty:
      query.enabled &&
      !!query.uid &&
      query.loaded &&
      !query.busy &&
      !query.error &&
      query.online &&
      !sightings.length,
  }
}
