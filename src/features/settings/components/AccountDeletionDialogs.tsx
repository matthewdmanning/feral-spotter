import type { AccountDeletionStep } from '@/src/features/settings/config/deletionSteps'
import { accountDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { CheckboxRow } from '@/src/shared/ui/molecules/CheckboxRow'
import { DeletionIdentityStep } from './DeletionIdentityStep'
import { DeletionWarningDialog } from './DeletionWarningDialog'

/** What the dialogs read from useAccountDeletion. */
export interface AccountDeletionDialogState {
  step: AccountDeletionStep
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
      <DeletionWarningDialog
        title={accountDeletionCopy.warningTitle}
        body={[
          accountDeletionCopy.warningBody,
          accountDeletionCopy.pastUseBody,
        ]}
        confirmLabel={accountDeletionCopy.confirm}
        onConfirm={deletion.confirmWarning}
        onCancel={close}
      >
        <CheckboxRow
          label={accountDeletionCopy.alsoDeleteSightings}
          checked={deletion.deleteSightings}
          onChange={deletion.setDeleteSightings}
        />
      </DeletionWarningDialog>
    )
  }

  if (step === 'sightingsWarning') {
    return (
      <DeletionWarningDialog
        title={accountDeletionCopy.sightingsTitle}
        body={[accountDeletionCopy.sightingsBody]}
        confirmLabel={accountDeletionCopy.sightingsConfirm}
        onConfirm={deletion.confirmSightings}
        onCancel={close}
      />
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
