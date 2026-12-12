import { Text } from '@/src/shared/ui/atoms/Text'
import { View } from 'react-native'
import { formatCopy, organizationCopy } from '@/src/shared/config/text'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { useOrganizationPermissions } from '@/src/features/organizations/sharing/hooks/useOrganizationPermissions'
import { isRevoking } from '@/src/features/organizations/sharing/lib/permissionScope'
import {
  FALLBACK_ORGANIZATION_NAME,
  includedSummary,
} from '@/src/features/organizations/sharing/lib/sharing'
import { styles } from '@/src/features/organizations/components/styles'
import { formatInlineDateTime } from '@/src/shared/utils/formatDateTime'

const copy = organizationCopy.permissions

/** Existing permissions stay manageable even after a flag is turned off. */
export function OrganizationPermissions({
  submissionId,
  organizationId,
}: {
  submissionId?: string
  organizationId?: string
}) {
  const view = useOrganizationPermissions({ submissionId, organizationId })
  if (!view.visible) return null
  const { permissions, pending, revoke } = view
  return (
    <GlassSurface kind="card" style={styles.card}>
      <Text style={styles.title}>{copy.title}</Text>
      <Text style={styles.hint}>{copy.deliveryNotice}</Text>
      {organizationId && view.empty && (
        <Text style={styles.body}>{copy.noPermissions}</Text>
      )}
      {permissions.map((permission) => {
        const revoking = isRevoking(permission, pending)
        return (
          <View
            style={styles.permissionGroup}
            key={`${permission.organizationId}-${permission.submissionId}`}
          >
            <Text style={styles.body}>
              {formatCopy(copy.permissionStatus, {
                organization: permission.organizationName,
                status: permission.revokedAt
                  ? copy.revoked
                  : revoking
                    ? copy.revocationPending
                    : copy.permissionSaved,
              })}
            </Text>
            {organizationId && !permission.revokedAt && (
              <Text style={styles.hint}>
                {formatCopy(copy.sightingDetails, {
                  date: formatInlineDateTime(permission.confirmedAt),
                  fields: includedSummary(
                    {
                      fields: permission.fields,
                      name: permission.data.contact?.name ?? '',
                      phone: permission.data.contact?.phone ?? '',
                    },
                    permission.anonymous,
                  ),
                })}
              </Text>
            )}
            {(submissionId || organizationId) &&
              !permission.revokedAt &&
              !revoking && (
                <TextButton
                  tone="danger"
                  onPress={() =>
                    revoke(
                      permission.organizationId,
                      permission.submissionId,
                      organizationId ? permission.confirmedAt : undefined,
                    )
                  }
                >
                  {organizationId
                    ? formatCopy(copy.revokeNamedSighting, {
                        date: formatInlineDateTime(permission.confirmedAt),
                      })
                    : copy.revokeForSighting}
                </TextButton>
              )}
          </View>
        )
      })}
      {pending.map((item) =>
        item.action === 'grant' ? (
          <View style={styles.permissionGroup} key={item.mutationId}>
            <Text style={styles.body}>
              {formatCopy(copy.pendingStatus, {
                organization:
                  item.organizationName ?? FALLBACK_ORGANIZATION_NAME,
                status: item.requiresConfirmation
                  ? copy.notSharedReview
                  : copy.permissionPendingConnection,
              })}
            </Text>
            {item.requiresConfirmation && view.canReview && (
              <TextButton
                onPress={() => {
                  void view.review(item)
                }}
              >
                {copy.reviewSharing}
              </TextButton>
            )}
            <TextButton
              tone="danger"
              onPress={() =>
                revoke(item.organizationId, item.grant.submissionId)
              }
            >
              {copy.cancelPermission}
            </TextButton>
          </View>
        ) : null,
      )}
      {!submissionId &&
        view.organizations.map(([id, name]) => (
          <TextButton key={id} tone="danger" onPress={() => revoke(id)}>
            {formatCopy(copy.revokeAllForOrganization, {
              organization: name,
            })}
          </TextButton>
        ))}
      {pending
        .filter((item) => item.action !== 'grant')
        .map((item) => (
          <Text key={item.mutationId} style={styles.body}>
            {copy.revocationPendingConnection}
          </Text>
        ))}
      {pending.length > 0 && (
        <TextButton onPress={view.retrySync}>{copy.retrySync}</TextButton>
      )}
      {!!view.message && <Text style={styles.hint}>{view.message}</Text>}
    </GlassSurface>
  )
}
