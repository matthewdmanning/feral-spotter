/**
 * features/organizations/sharing/hooks/useOrganizationPermissions.ts
 * The Permissions card's state and actions: its scoped permissions, a
 * confirmed revoke, a re-review of a grant that needs it, and a retry.
 * Existing permissions stay manageable even after the flag is turned off.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import {
  EMPTY_ORGANIZATION_ACCOUNT,
  persistOrganizationSharing,
  useOrganizationSharingStore,
  type PendingOrganizationAction,
  type ReviewedGrant,
} from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import {
  grantedOrganizations,
  organizationNameIn,
  reviewMessage,
  scopePermissions,
  type PermissionScope,
} from '@/src/features/organizations/sharing/lib/permissionScope'
import {
  commonCopy,
  formatCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { formatDateTime } from '@/src/shared/utils/formatDateTime'

const copy = organizationCopy.permissions

export function useOrganizationPermissions(scope: PermissionScope) {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const enabled = useOrganizationsFlag((s) => s.enabled)
  const hydrated = useOrganizationSharingStore((s) => s.hydrated)
  const account = useOrganizationSharingStore((s) =>
    uid
      ? (s.accounts[uid] ?? EMPTY_ORGANIZATION_ACCOUNT)
      : EMPTY_ORGANIZATION_ACCOUNT,
  )
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (uid && hydrated) void useOrganizationSharingStore.getState().sync(uid)
  }, [uid, hydrated])

  const { permissions, pending } = scopePermissions(account, scope)
  const empty = !permissions.length && !pending.length
  // An organization's page always shows the card; elsewhere only with content.
  const visible = !!uid && hydrated && (!!scope.organizationId || !empty)

  /** `sharedAt` names the Sighting by when it was shared; ids mean nothing to people. */
  const revoke = (
    organizationId: string,
    sightingId?: string,
    sharedAt?: string,
  ) => {
    if (!uid) return
    const name = organizationNameIn(organizationId, permissions, pending)
    showAlert(
      copy.revokeTitle,
      formatCopy(
        !sightingId
          ? copy.revokeOrganizationMessage
          : sharedAt
            ? copy.revokeSharedSightingMessage
            : copy.revokeSightingMessage,
        {
          organization: name,
          date: sharedAt ? formatDateTime(sharedAt) : '',
        },
      ),
      [
        { text: commonCopy.cancel, style: 'cancel' },
        {
          text: copy.revoke,
          style: 'destructive',
          onPress: () => {
            // The account may have changed while the dialog was open.
            if (useAuthStore.getState().user?.uid !== uid) return
            useOrganizationSharingStore
              .getState()
              .revoke(uid, organizationId, sightingId)
          },
        },
      ],
    )
  }

  const review = async (item: PendingOrganizationAction) => {
    if (!uid) return
    const state = useOrganizationSharingStore.getState()
    let reviewed: ReviewedGrant | null
    try {
      reviewed = await state.prepareReview(uid, item.mutationId)
    } catch {
      captureHandledError('[useOrganizationPermissions] review')
      setMessage(copy.connectToReview)
      return
    }
    if (!reviewed) {
      setMessage(copy.organizationUnavailable)
      return
    }
    showAlert(copy.confirmAgainTitle, reviewMessage(reviewed), [
      { text: commonCopy.cancel, style: 'cancel' },
      {
        text: organizationCopy.submission.confirmSharing,
        onPress: async () => {
          if (!state.reconfirm(uid, item.mutationId, reviewed)) {
            setMessage(copy.choicesChanged)
            return
          }
          try {
            await persistOrganizationSharing()
            void state.sync(uid)
          } catch {
            captureHandledError('[useOrganizationPermissions] save')
            setMessage(copy.permissionPending)
          }
        },
      },
    ])
  }

  const retrySync = () => {
    if (uid) void useOrganizationSharingStore.getState().sync(uid)
  }

  return {
    visible,
    empty,
    /** Re-review needs the server, so it is offered only with the flag on. */
    canReview: enabled,
    permissions,
    pending,
    organizations: grantedOrganizations(permissions, pending),
    message,
    revoke,
    review,
    retrySync,
  }
}
