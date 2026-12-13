import type { UserDataDeletionStep } from '@/src/features/settings/config/deletionSteps'
import { userDataDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { DeletionIdentityStep } from './DeletionIdentityStep'
import { DeletionWarningDialog } from './DeletionWarningDialog'

/** What the dialogs read from useUserDataDeletion. */
export interface UserDataDeletionDialogState {
  step: UserDataDeletionStep
  usesPassword: boolean
  password: string
  setPassword: (value: string) => void
  close: () => void
  confirmWarning: () => void
  submitPassword: () => void
}

/** The Delete My Data guard (#537): one dialog per step of useUserDataDeletion. */
export function UserDataDeletionDialogs({
  deletion,
}: {
  deletion: UserDataDeletionDialogState
}) {
  const { step, close } = deletion
  if (step === 'closed') return null

  if (step === 'warning') {
    return (
      <DeletionWarningDialog
        title={userDataDeletionCopy.warningTitle}
        body={[
          userDataDeletionCopy.warningBody,
          userDataDeletionCopy.pastUseBody,
        ]}
        confirmLabel={userDataDeletionCopy.confirm}
        onConfirm={deletion.confirmWarning}
        onCancel={close}
      />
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
