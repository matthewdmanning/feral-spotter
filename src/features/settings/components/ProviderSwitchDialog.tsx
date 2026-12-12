import { authCopy, commonCopy, formatCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { ActivityIndicator } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import type { useProviderSwitch } from '@/src/features/auth/hooks/useProviderSwitch'
import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { styles } from './settingsPage.styles'

const PROVIDER_NAMES = {
  google: authCopy.providerNameGoogle,
  apple: authCopy.providerNameApple,
  facebook: authCopy.providerNameFacebook,
} as const

/**
 * The provider switch dialogs (#400): verify the email, explain, set a
 * password, and finish. While working, one spinner dialog that cannot be dismissed.
 */
export function ProviderSwitchDialog({
  providerSwitch,
}: {
  providerSwitch: ReturnType<typeof useProviderSwitch>
}) {
  const { theme } = useUnistyles()
  const { step, provider, busy } = providerSwitch
  if (step === 'idle' || !provider) return null
  const name = PROVIDER_NAMES[provider]

  if (busy) {
    return (
      <DialogShell
        title={authCopy.switchWorkingTitle}
        onRequestClose={() => undefined}
      >
        <ActivityIndicator color={theme.colors.accent} />
      </DialogShell>
    )
  }

  if (step === 'verify') {
    return (
      <DialogShell
        title={authCopy.switchUnverifiedTitle}
        onRequestClose={providerSwitch.close}
      >
        <Text style={styles.dialogBody}>
          {authCopy.switchUnverifiedMessage}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={providerSwitch.close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton onPress={() => void providerSwitch.sendVerification()}>
            {authCopy.switchSendVerification}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  if (step === 'password') {
    return (
      <DialogShell
        title={authCopy.switchPasswordTitle}
        onRequestClose={providerSwitch.close}
      >
        <TextField
          label={authCopy.password}
          placeholder={authCopy.password}
          secureTextEntry
          autoComplete="new-password"
          value={providerSwitch.password}
          onChangeText={providerSwitch.setPassword}
        />
        <TextField
          label={authCopy.confirmPassword}
          placeholder={authCopy.confirmPassword}
          secureTextEntry
          autoComplete="new-password"
          value={providerSwitch.confirm}
          onChangeText={providerSwitch.setConfirm}
        />
        <ButtonRow>
          <AppButton variant="secondary" onPress={providerSwitch.close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton
            onPress={() => void providerSwitch.submitPassword()}
            disabled={!providerSwitch.password || !providerSwitch.confirm}
          >
            {authCopy.switchPasswordConfirm}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  if (step === 'finish') {
    return (
      <DialogShell
        title={authCopy.switchFinishTitle}
        onRequestClose={providerSwitch.close}
      >
        <Text style={styles.dialogBody}>
          {formatCopy(authCopy.switchFinishBodyTemplate, { provider: name })}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={providerSwitch.close}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton onPress={() => void providerSwitch.finish()}>
            {settingsCopy.finishSwitch}
          </AppButton>
        </ButtonRow>
      </DialogShell>
    )
  }

  return (
    <DialogShell
      title={authCopy.switchExplainTitle}
      onRequestClose={providerSwitch.close}
    >
      <Text style={styles.dialogBody}>
        {formatCopy(authCopy.switchExplainBodyTemplate, { provider: name })}
      </Text>
      <ButtonRow>
        <AppButton onPress={providerSwitch.choosePassword}>
          {authCopy.switchSetPassword}
        </AppButton>
      </ButtonRow>
      <TextButton tone="muted" onPress={providerSwitch.close}>
        {commonCopy.cancel}
      </TextButton>
    </DialogShell>
  )
}
