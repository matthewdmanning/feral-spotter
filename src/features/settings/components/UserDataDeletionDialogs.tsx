import { userDataDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import type { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'
import { DeletionIdentityStep } from './DeletionIdentityStep'
import { styles } from './settingsPage.styles'

/** The Delete My Data guard (#537): one dialog per step of useUserDataDeletion. */
export function UserDataDeletionDialogs({
  deletion,
}: {
  deletion: ReturnType<typeof useUserDataDeletion>
}) {
  const { step, close } = deletion
  if (step === 'closed') return null

  if (step === 'warning') {
    return (
      <DialogShell
        title={userDataDeletionCopy.warningTitle}
        onRequestClose={close}
      >
        <Text style={styles.dialogBody}>
          {userDataDeletionCopy.warningBody}
        </Text>
        <Text style={styles.dialogBody}>
          {userDataDeletionCopy.pastUseBody}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton variant="danger" onPress={deletion.confirmWarning}>
            {userDataDeletionCopy.confirm}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  return (
    <DeletionIdentityStep
      title={userDataDeletionCopy.passwordTitle}
      busyTitle={userDataDeletionCopy.deletingTitle}
      actionLabel={userDataDeletionCopy.confirm}
      usesPassword={deletion.usesPassword}
      deleting={step === 'deleting'}
      password={deletion.password}
      onChangePassword={deletion.setPassword}
      onSubmit={deletion.submitPassword}
      onCancel={close}
    />
  )
}
