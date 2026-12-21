import { Text } from '@/src/shared/ui/atoms/Text'
import {
  commonCopy,
  formatCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { router } from 'expo-router'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { useSubmissionSharing } from '@/src/features/organizations/sharing/hooks/useSubmissionSharing'
import { CheckboxRow } from '@/src/shared/ui/molecules/CheckboxRow'
import { styles } from '@/src/features/organizations/components/styles'

const copy = organizationCopy.submission

export function SubmissionOrganizations() {
  const sharing = useSubmissionSharing()
  if (!sharing.visible) return null
  const { directory, contact } = sharing
  return (
    <GlassSurface kind="card" style={styles.card}>
      <Text style={styles.title}>{copy.title}</Text>
      <CheckboxRow
        label={copy.injuredCat}
        checked={sharing.reportInjured}
        onChange={sharing.setReportInjured}
      />
      <Text style={styles.hint}>{copy.noContactNotice}</Text>
      {!sharing.hasLocation ? (
        <Text style={styles.body}>{copy.locationNeeded}</Text>
      ) : (
        <>
          {directory.loading && (
            <Text style={styles.hint}>{copy.updatingCoverage}</Text>
          )}
          {(!directory.online || directory.refreshFailed) && (
            <Text style={styles.hint}>
              {sharing.savedCoverageDate
                ? formatCopy(copy.savedCoverage, {
                    date: sharing.savedCoverageDate,
                  })
                : directory.online
                  ? copy.coverageUnavailable
                  : copy.connectForCoverage}
            </Text>
          )}
          {directory.refreshFailed && (
            <TextButton onPress={() => void directory.refresh()}>
              {copy.retryCoverage}
            </TextButton>
          )}
          {!directory.loading &&
            directory.cache &&
            !directory.organizations.length && (
              <Text style={styles.body}>
                {directory.online && !directory.refreshFailed
                  ? copy.noCoverage
                  : copy.noSavedCoverage}
              </Text>
            )}
          {directory.organizations.map((org) => (
            <CheckboxRow
              key={org.id}
              label={org.name}
              checked={sharing.isSelected(org.id)}
              onChange={(checked) => sharing.setSelected(org.id, checked)}
            />
          ))}
        </>
      )}
      {sharing.sharing && (
        <>
          <CheckboxRow
            label={copy.anonymous}
            checked={sharing.anonymous}
            onChange={sharing.setAnonymous}
          />
          <Text style={styles.body}>
            {formatCopy(copy.included, { fields: sharing.includedFields })}
          </Text>
          {contact.email !== null && (
            <Text style={styles.hint}>
              {formatCopy(copy.emailValue, {
                email: contact.email || commonCopy.notAvailable,
              })}
            </Text>
          )}
          {contact.name !== null && (
            <Text style={styles.hint}>
              {formatCopy(copy.nameValue, {
                name: contact.name || commonCopy.notConfigured,
              })}
            </Text>
          )}
          {contact.phone !== null && (
            <Text style={styles.hint}>
              {formatCopy(copy.phoneValue, {
                phone: contact.phone || commonCopy.notConfigured,
              })}
            </Text>
          )}
          <Text style={styles.hint}>{copy.revocationDisclosure}</Text>
          <CheckboxRow
            label={copy.confirmSharing}
            checked={sharing.confirmed}
            onChange={sharing.setConfirmed}
          />
        </>
      )}
      {sharing.canDecline && (
        <TextButton onPress={sharing.decline}>{copy.declineSharing}</TextButton>
      )}
      <TextButton onPress={() => router.push('/organization-sharing')}>
        {copy.configureFields}
      </TextButton>
    </GlassSurface>
  )
}
