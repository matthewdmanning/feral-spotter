import { authCopy, commonCopy, formatCopy } from '@/src/shared/config/text'
import { maskEmail } from '@/src/shared/utils/maskEmail'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import type { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { styles } from './settingsPage.styles'

/** The Reset Password confirmation: names the masked address, then sends. */
export function PasswordResetDialog({
  reset,
}: {
  reset: ReturnType<typeof usePasswordReset>
}) {
  if (!reset.confirming) return null
  return (
    <DialogShell
      title={authCopy.resetPasswordConfirmTitle}
      onRequestClose={reset.close}
    >
      <Text style={styles.dialogBody}>
        {formatCopy(authCopy.resetPasswordConfirmBodyTemplate, {
          email: maskEmail(reset.email ?? ''),
        })}
      </Text>
      <ButtonRow>
        <AppButton
          variant="secondary"
          onPress={reset.close}
          disabled={reset.busy}
        >
          {commonCopy.cancel}
        </AppButton>
        <AppButton
          onPress={() => void reset.confirm()}
          disabled={reset.busy}
          loading={reset.busy}
        >
          {authCopy.resetPasswordSend}
        </AppButton>
      </ButtonRow>
    </DialogShell>
  )
}
