import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useCommunications } from '@/src/features/settings/hooks/useCommunications'
import { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { useProviderSwitch } from '@/src/features/auth/hooks/useProviderSwitch'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import {
  authCopy,
  formatCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { DELETE_ACCOUNT_URL } from '@/src/shared/config/constants'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { useAccountDeletion } from '@/src/workflows/account-deletion/hooks/useAccountDeletion'
import { router } from 'expo-router'
import { View } from 'react-native'
import { AccountDeletionDialogs } from './AccountDeletionDialogs'
import { PasswordResetDialog } from './PasswordResetDialog'
import { ProviderSwitchDialog } from './ProviderSwitchDialog'
import { SettingsPage } from './SettingsPage'
import { styles } from './index.styles'

const PROVIDER_NAMES = {
  google: authCopy.providerNameGoogle,
  apple: authCopy.providerNameApple,
  facebook: authCopy.providerNameFacebook,
} as const

/** Who the user is: sign-in, email, organizations, and account deletion. */
export default function AccountScreen() {
  const organizationsEnabled = useOrganizationsEnabled()
  // Email updates are an opt-in kept in the consent store; a change applies
  // at once.
  const communications = useCommunications()
  const { accountEmail, emailField } = communications
  const signedIn = useAuthStore((s) => s.user !== null)
  const passwordReset = usePasswordReset()
  const providerSwitch = useProviderSwitch()
  const signInProvider = providerSwitch.provider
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
      {signedIn && passwordReset.method && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {settingsCopy.signIn}
          </Text>
          {signInProvider ? (
            <>
              <Text style={styles.subtitle}>
                {formatCopy(settingsCopy.signedInWithTemplate, {
                  provider: PROVIDER_NAMES[signInProvider],
                })}
              </Text>
              {providerSwitch.available ? (
                <AppButton variant="secondary" onPress={providerSwitch.open}>
                  {providerSwitch.canFinish
                    ? settingsCopy.finishSwitch
                    : settingsCopy.switchToEmail}
                </AppButton>
              ) : (
                DELETE_ACCOUNT_URL && (
                  <Text style={styles.hint}>
                    {formatCopy(settingsCopy.disconnectHintTemplate, {
                      provider: PROVIDER_NAMES[signInProvider],
                    })}
                  </Text>
                )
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
            {communications.offerUpdates && (
              <View style={styles.actionRow}>
                <Text style={styles.rowLabel}>{settingsCopy.emailUpdates}</Text>
                {communications.subscribed ? (
                  // Rare: the same size as Subscribe, less weight.
                  <AppButton
                    variant="ghost"
                    size="compact"
                    onPress={communications.unsubscribe}
                  >
                    {settingsCopy.unsubscribe}
                  </AppButton>
                ) : (
                  <AppButton
                    variant="secondary"
                    size="compact"
                    onPress={communications.subscribe}
                  >
                    {settingsCopy.subscribe}
                  </AppButton>
                )}
              </View>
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

      {organizationsEnabled && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {organizationCopy.membership.title}
          </Text>
          <TextButton
            onPress={() => router.push('/organizations')}
            accessibilityRole="link"
          >
            {organizationCopy.membership.manage}
          </TextButton>
        </GlassSurface>
      )}

      {/* Rare and destructive: last, in its own card. */}
      {DELETE_ACCOUNT_URL && signedIn && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {settingsCopy.account}
          </Text>
          <AppButton variant="danger" onPress={deletion.open}>
            {settingsCopy.deleteAccount}
          </AppButton>
        </GlassSurface>
      )}
    </SettingsPage>
  )
}
