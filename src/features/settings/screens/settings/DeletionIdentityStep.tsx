import { authCopy, commonCopy } from '@/src/shared/config/text'
import { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { ActivityIndicator } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'

/**
 * The identity step of a deletion guard (#433, #537): a password account
 * types its password; a provider account sees only the busy state while the
 * provider's own sheet runs. While deleting, neither can be dismissed.
 */
export function DeletionIdentityStep({
  title,
  busyTitle,
  actionLabel,
  usesPassword,
  deleting,
  password,
  onChangePassword,
  onSubmit,
  onCancel,
}: {
  title: string
  busyTitle: string
  actionLabel: string
  usesPassword: boolean
  deleting: boolean
  password: string
  onChangePassword: (password: string) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  const { theme } = useUnistyles()
  const reset = usePasswordReset()
  if (deleting && !usesPassword) {
    // The provider's own sheet re-authenticates; this is the busy state.
    return (
      <DialogShell title={busyTitle} onRequestClose={() => undefined}>
        <ActivityIndicator color={theme.colors.accent} />
      </DialogShell>
    )
  }
  // While deleting, the password dialog stays up as the busy state.
  return (
    <DialogShell
      title={title}
      onRequestClose={deleting ? () => undefined : onCancel}
    >
      <TextField
        label={authCopy.password}
        placeholder={authCopy.password}
        secureTextEntry
        autoComplete="current-password"
        value={password}
        onChangeText={onChangePassword}
        editable={!deleting}
      />
      {/* An email-link account has no password: Firebase cannot tell the app
          which kind it is, so every password account can set one here. */}
      <TextButton
        onPress={() => void reset.confirm()}
        disabled={deleting || reset.busy}
        tone="muted"
      >
        {authCopy.noPasswordSetOne}
      </TextButton>
      <ButtonRow>
        <AppButton variant="secondary" onPress={onCancel} disabled={deleting}>
          {commonCopy.cancel}
        </AppButton>
        <AppButton
          variant="danger"
          onPress={onSubmit}
          disabled={deleting || !password}
          loading={deleting}
        >
          {actionLabel}
        </AppButton>
      </ButtonRow>
    </DialogShell>
  )
}
