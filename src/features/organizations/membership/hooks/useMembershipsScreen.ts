/**
 * features/organizations/membership/hooks/useMembershipsScreen.ts
 * The Organizations tab's view model: the invite code and when it may be
 * sent, the Arrange mode with its draft order, and where each row goes.
 * MembershipsScreen only renders what this returns.
 */

import { router } from 'expo-router'
import { useState } from 'react'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useMemberships } from '@/src/features/organizations/membership/hooks/useMemberships'
import { useMembershipOrderStore } from '@/src/features/organizations/membership/hooks/useMembershipOrderStore'
import { orderMemberships } from '@/src/features/organizations/membership/lib/summary'

export function useMembershipsScreen() {
  const query = useMemberships()
  const hasName = !!useAuthStore((s) => s.user?.displayName?.trim())
  const savedOrder = useMembershipOrderStore((s) =>
    query.uid ? s.orders[query.uid] : undefined,
  )
  const setOrder = useMembershipOrderStore((s) => s.setOrder)
  const [code, setCode] = useState('')
  // Organization ids while Arrange is active; null otherwise.
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null)
  const [dragging, setDragging] = useState(false)
  const arranging = draftOrder !== null
  const memberships = orderMemberships(
    query.memberships,
    draftOrder ?? savedOrder,
  )
  const signedIn = !!query.uid

  const stopArranging = () => {
    setDraftOrder(null)
    setDragging(false)
  }

  return {
    query,
    memberships,
    signedIn,
    /** A display name is needed before a request to join is sent. */
    hasName,
    code,
    setCode,
    canJoin: query.online && !query.busy && hasName && !!code.trim(),
    join: () => {
      void query
        .request({ action: 'joinOrganization', code: code.trim() })
        .then((ok) => {
          if (ok) setCode('')
        })
    },
    /** Signed in, online, settled and in no organization. */
    showEmpty:
      signedIn &&
      query.online &&
      !query.error &&
      !query.busy &&
      !memberships.length,
    arranging,
    dragging,
    setDragging,
    setDraftOrder,
    canArrange: !arranging && signedIn && memberships.length > 1,
    startArranging: () =>
      setDraftOrder(memberships.map((m) => m.organizationId)),
    cancelArranging: stopArranging,
    saveOrder: () => {
      if (query.uid && draftOrder) setOrder(query.uid, draftOrder)
      stopArranging()
    },
    openOrganization: (id: string) =>
      router.push({ pathname: '/organizations/[id]', params: { id } }),
    openSharing: () => router.push('/organization-sharing'),
  }
}
