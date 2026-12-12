import { accountDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { CheckboxRow } from '@/src/shared/ui/molecules/CheckboxRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { DeletionIdentityStep } from './DeletionIdentityStep'
import { styles } from './settingsPage.styles'

/** What the dialogs read from useAccountDeletion. */
export interface AccountDeletionDialogState {
  step: 'closed' | 'warning' | 'sightingsWarning' | 'password' | 'deleting'
  usesPassword: boolean
  deleteSightings: boolean
  setDeleteSightings: (value: boolean) => void
  password: string
  setPassword: (value: string) => void
  close: () => void
  confirmWarning: () => void
  confirmSightings: () => void
  submitPassword: () => void
}

/** The deletion guard (#433): one dialog per step of useAccountDeletion. */
export function AccountDeletionDialogs({
  deletion,
}: {
  deletion: AccountDeletionDialogState
}) {
  const { step, close } = deletion
  if (step === 'closed') return null

  if (step === 'warning') {
    return (
      <DialogShell
        title={accountDeletionCopy.warningTitle}
        onRequestClose={close}
      >
        <Text style={styles.dialogBody}>{accountDeletionCopy.warningBody}</Text>
        <Text style={styles.dialogBody}>{accountDeletionCopy.pastUseBody}</Text>
        <CheckboxRow
          label={accountDeletionCopy.alsoDeleteSightings}
          checked={deletion.deleteSightings}
          onChange={deletion.setDeleteSightings}
        />
        <ButtonRow>
          <AppButton variant="secondary" onPress={close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton variant="danger" onPress={deletion.confirmWarning}>
            {accountDeletionCopy.confirm}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  if (step === 'sightingsWarning') {
    return (
      <DialogShell
        title={accountDeletionCopy.sightingsTitle}
        onRequestClose={close}
      >
        <Text style={styles.dialogBody}>
          {accountDeletionCopy.sightingsBody}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton variant="danger" onPress={deletion.confirmSightings}>
            {accountDeletionCopy.sightingsConfirm}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  return (
    <DeletionIdentityStep
      title={accountDeletionCopy.passwordTitle}
      busyTitle={accountDeletionCopy.deletingTitle}
      actionLabel={
        deletion.deleteSightings
          ? accountDeletionCopy.sightingsConfirm
          : accountDeletionCopy.confirm
      }
      usesPassword={deletion.usesPassword}
      deleting={step === 'deleting'}
      password={deletion.password}
      onChangePassword={deletion.setPassword}
      onSubmit={deletion.submitPassword}
      onCancel={close}
    />
  )
}
