import { Text } from '@/src/shared/ui/atoms/Text'
import { formatCopy, organizationCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { CheckboxRow } from '@/src/shared/ui/molecules/CheckboxRow'
import { SharingFieldInputs } from '@/src/features/organizations/components/SharingFieldInputs'
import { useLeaveChoices } from '@/src/features/organizations/membership/hooks/useLeaveChoices'
import { styles } from '@/src/features/organizations/components/styles'
import type { LeaveChoice } from '@/functions/src/organizations/membership/domain'

const copy = organizationCopy.leave

export function LeaveChoices(props: {
  uid: string
  organizationId: string
  busy: boolean
  onLeave: (choice: LeaveChoice) => Promise<boolean>
}) {
  const leave = useLeaveChoices(props)
  const { keep, disabled } = leave
  return (
    <>
      <Text style={styles.body}>{copy.disclosure}</Text>
      <CheckboxRow
        label={copy.keep}
        checked={keep}
        disabled={disabled}
        onChange={leave.setKeep}
      />
      {keep && (
        <>
          <Text style={styles.hint}>{copy.retainedDisclosure}</Text>
          <CheckboxRow
            label={organizationCopy.submission.anonymous}
            checked={leave.anonymous}
            disabled={disabled}
            onChange={leave.setAnonymous}
          />
          <SharingFieldInputs
            settings={leave.settings}
            email={leave.email}
            disabled={disabled}
            hideContact={leave.anonymous}
            onChange={leave.setSettings}
          />
          <Text style={styles.hint}>
            {leave.anonymous
              ? copy.anonymousDisclosure
              : copy.contactDisclosure}
          </Text>
          {leave.reviewed ? (
            <Text style={styles.body}>
              {formatCopy(copy.reviewSummary, { count: leave.shareCount })}
            </Text>
          ) : (
            <AppButton
              disabled={props.busy}
              loading={leave.loading}
              onPress={leave.requestReview}
            >
              {copy.review}
            </AppButton>
          )}
        </>
      )}
      {!!leave.error && (
        <Text accessibilityRole="alert" style={styles.body}>
          {leave.error}
        </Text>
      )}
      <AppButton
        variant={keep ? 'primary' : 'danger'}
        disabled={!leave.canLeave}
        onPress={leave.leave}
      >
        {keep ? copy.confirmKeep : copy.confirmRevoke}
      </AppButton>
    </>
  )
}
