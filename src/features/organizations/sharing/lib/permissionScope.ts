/**
 * features/organizations/sharing/lib/permissionScope.ts
 * The permissions and pending actions one Permissions card shows: all of
 * them, one organization's, or one Sighting's. Pure, so the rules stay
 * testable without the card.
 */

import type {
  AccountSharing,
  PendingOrganizationAction,
  ReviewedGrant,
} from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import {
  FALLBACK_ORGANIZATION_NAME,
  includedSummary,
} from '@/src/features/organizations/sharing/lib/sharing'
import { formatCopy, organizationCopy } from '@/src/shared/config/text'
type Permission = AccountSharing['ledger']['permissions'][number]

export interface PermissionScope {
  organizationId?: string
  submissionId?: string
}

/** The scope's saved permissions and its pending actions. */
export function scopePermissions(
  account: AccountSharing,
  { organizationId, submissionId }: PermissionScope,
): { permissions: Permission[]; pending: PendingOrganizationAction[] } {
  const permissions = account.ledger.permissions.filter(
    (p) =>
      (!organizationId || p.organizationId === organizationId) &&
      (!submissionId || p.submissionId === submissionId),
  )
  const pending = account.outbox.filter(
    (p) =>
      (!organizationId || p.organizationId === organizationId) &&
      (!submissionId ||
        p.action === 'revokeOrganization' ||
        (p.action === 'revoke' && p.submissionId === submissionId) ||
        (p.action === 'grant' && p.grant.submissionId === submissionId)),
  )
  return { permissions, pending }
}

/** A revocation of this permission is waiting to be delivered. */
export function isRevoking(
  permission: Permission,
  pending: readonly PendingOrganizationAction[],
): boolean {
  return pending.some(
    (item) =>
      item.organizationId === permission.organizationId &&
      (item.action === 'revokeOrganization' ||
        (item.action === 'revoke' &&
          item.submissionId === permission.submissionId)),
  )
}

/** Organizations with a live or pending grant, each once: [id, name]. */
export function grantedOrganizations(
  permissions: readonly Permission[],
  pending: readonly PendingOrganizationAction[],
): [string, string][] {
  return [
    ...new Map([
      ...permissions
        .filter((p) => !p.revokedAt)
        .map((p) => [p.organizationId, p.organizationName] as const),
      ...pending
        .filter((p) => p.action === 'grant')
        .map(
          (p) =>
            [
              p.organizationId,
              p.organizationName ?? FALLBACK_ORGANIZATION_NAME,
            ] as const,
        ),
    ]).entries(),
  ]
}

/** The name to show for an organization in this scope. */
export function organizationNameIn(
  organizationId: string,
  permissions: readonly Permission[],
  pending: readonly PendingOrganizationAction[],
): string {
  return (
    permissions.find((p) => p.organizationId === organizationId)
      ?.organizationName ??
    pending.find((p) => p.organizationId === organizationId)
      ?.organizationName ??
    FALLBACK_ORGANIZATION_NAME
  )
}

/** The re-confirmation text: what the grant would share now. */
export function reviewMessage({
  grant,
  organizationName,
}: ReviewedGrant): string {
  const copy = organizationCopy.permissions
  const contact = [
    grant.settings.name,
    grant.contactEmail,
    grant.settings.phone,
  ].filter(Boolean)
  const contactSummary = grant.anonymous
    ? copy.anonymousContact
    : contact.length
      ? formatCopy(copy.contactValue, {
          contact: contact.join(organizationCopy.listSeparator),
        })
      : copy.noContactSelected
  return formatCopy(copy.reviewCurrentCoverage, {
    organization: organizationName,
    fields: includedSummary(grant.settings, grant.anonymous),
    contact: contactSummary,
  })
}
