import { sightingDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import type { useSightingDeletion } from '@/src/workflows/sighting-deletion/hooks/useSightingDeletion'
import { DeletionIdentityStep } from './DeletionIdentityStep'
import { styles } from './index.styles'

/** The Sighting deletion guard (#537): one dialog per step of useSightingDeletion. */
export function SightingDeletionDialogs({
  deletion,
}: {
  deletion: ReturnType<typeof useSightingDeletion>
}) {
  const { step, close } = deletion
  if (step === 'closed') return null

  if (step === 'warning') {
    return (
      <DialogShell
        title={sightingDeletionCopy.warningTitle}
        onRequestClose={close}
      >
        <Text style={styles.dialogBody}>
          {sightingDeletionCopy.warningBody}
        </Text>
        <Text style={styles.dialogBody}>
          {sightingDeletionCopy.pastUseBody}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton variant="danger" onPress={deletion.confirmWarning}>
            {sightingDeletionCopy.confirm}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  return (
    <DeletionIdentityStep
      title={sightingDeletionCopy.passwordTitle}
      busyTitle={sightingDeletionCopy.deletingTitle}
      actionLabel={sightingDeletionCopy.confirm}
      usesPassword={deletion.usesPassword}
      deleting={step === 'deleting'}
      password={deletion.password}
      onChangePassword={deletion.setPassword}
      onSubmit={deletion.submitPassword}
      onCancel={close}
    />
  )
}
