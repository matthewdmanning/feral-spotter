import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useCommunications } from '@/src/features/settings/hooks/useCommunications'
import { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { useProviderSwitch } from '@/src/features/auth/hooks/useProviderSwitch'
import { authCopy, formatCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { useAccountDeletion } from '@/src/workflows/account-deletion/hooks/useAccountDeletion'
import { AccountDeletionDialogs } from '@/src/features/settings/components/AccountDeletionDialogs'
import { PasswordResetDialog } from '@/src/features/settings/components/PasswordResetDialog'
import { ProviderSwitchDialog } from '@/src/features/settings/components/ProviderSwitchDialog'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

/** Who the user is: sign-in, email and account deletion. */
export default function AccountScreen() {
  // Email updates are an opt-in kept in the consent store; a change applies
  // at once.
  const communications = useCommunications()
  const { accountEmail, emailField } = communications
  const passwordReset = usePasswordReset()
  const providerSwitch = useProviderSwitch()
  const deletion = useAccountDeletion()

  return (
    <SettingsPage
      overlay={
        <>
          <PasswordResetDialog reset={passwordReset} />
          <ProviderSwitchDialog providerSwitch={providerSwitch} />
          <AccountDeletionDialogs deletion={deletion} />
        </>
      }
    >
      {passwordReset.method && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {settingsCopy.signIn}
          </Text>
          {providerSwitch.providerName ? (
            <>
              <Text style={styles.subtitle}>
                {formatCopy(settingsCopy.signedInWithTemplate, {
                  provider: providerSwitch.providerName,
                })}
              </Text>
              {providerSwitch.available && (
                <AppButton variant="secondary" onPress={providerSwitch.open}>
                  {providerSwitch.canFinish
                    ? settingsCopy.finishSwitch
                    : settingsCopy.switchToEmail}
                </AppButton>
              )}
            </>
          ) : (
            <>
              <Text style={styles.subtitle}>
                {settingsCopy.signedInWithEmail}
              </Text>
              <AppButton variant="secondary" onPress={passwordReset.open}>
                {settingsCopy.resetPassword}
              </AppButton>
            </>
          )}
        </GlassSurface>
      )}

      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.communications}
        </Text>
        {accountEmail ? (
          <>
            <Text style={styles.body}>{accountEmail}</Text>
            {/* On and off apply at once, so a switch, not buttons. */}
            {communications.offerUpdates && (
              <ToggleRow
                label={settingsCopy.emailUpdates}
                value={communications.subscribed}
                onValueChange={(on) =>
                  void (on
                    ? communications.subscribe()
                    : communications.unsubscribe())
                }
              />
            )}
          </>
        ) : emailField.sentTo ? (
          <>
            <Text style={styles.body}>
              {formatCopy(settingsCopy.verificationSentTemplate, {
                email: emailField.sentTo,
              })}
            </Text>
            <TextButton onPress={emailField.clearSent}>
              {settingsCopy.useDifferentEmail}
            </TextButton>
          </>
        ) : (
          <>
            <TextField
              label={authCopy.email}
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              inputMode="email"
              textContentType="emailAddress"
              returnKeyType="done"
              value={emailField.newEmail}
              onChangeText={emailField.setNewEmail}
              onBlur={emailField.onBlur}
              onSubmitEditing={() => void communications.submitField()}
              error={emailField.error}
            />
            <AppButton
              variant="secondary"
              onPress={() => void communications.submitField()}
              loading={communications.pending !== null}
            >
              {communications.fieldAction === 'subscribe'
                ? settingsCopy.subscribe
                : authCopy.addEmail}
            </AppButton>
          </>
        )}
      </GlassSurface>

      {/* Rare and destructive: last, in its own card. The page is Account,
          so the card repeats no heading; the button names its target. */}
      {deletion.available && (
        <GlassSurface kind="card" style={styles.card}>
          <AppButton variant="danger" onPress={deletion.open}>
            {settingsCopy.deleteAccount}
          </AppButton>
        </GlassSurface>
      )}
    </SettingsPage>
  )
}
