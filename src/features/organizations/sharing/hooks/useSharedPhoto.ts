/**
 * features/organizations/sharing/hooks/useSharedPhoto.ts
 * One shared Sighting photo. It reports each settle, success or failure, so
 * the next photo can start. Shared photos stay memory-only: the query is
 * dropped as soon as nothing shows it.
 */

import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  isRequestCancelled,
  organizationErrorMessage,
  organizationRequest,
} from '@/src/features/organizations/lib/api'

export function useSharedPhoto({
  uid,
  organizationId,
  sightingId,
  index,
  onSettled,
}: {
  uid: string
  organizationId: string
  sightingId: string
  index: number
  onSettled: () => void
}) {
  const query = useQuery({
    queryKey: [
      'organizations',
      uid,
      'sharedPhoto',
      organizationId,
      sightingId,
      index,
    ],
    queryFn: ({ signal }) =>
      organizationRequest<{ image: string }>(
        { action: 'sharedPhoto', organizationId, id: sightingId, index },
        uid,
        { signal },
      ),
    gcTime: 0,
    staleTime: Infinity,
  })
  const { dataUpdatedAt, errorUpdatedAt, refetch } = query

  useEffect(() => {
    if (dataUpdatedAt || errorUpdatedAt) onSettled()
  }, [dataUpdatedAt, errorUpdatedAt, onSettled])

  const error =
    query.error && !query.isFetching && !isRequestCancelled(query.error)
      ? organizationErrorMessage(query.error)
      : ''

  return {
    image: query.data?.image ?? '',
    error,
    retry: () => void refetch(),
  }
}
