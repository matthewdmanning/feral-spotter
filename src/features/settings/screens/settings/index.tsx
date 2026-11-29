import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import {
  authCopy,
  commonCopy,
  formatCopy,
  navigationCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { SharingSettings } from '@/src/features/organizations/sharing/components/SharingSettings'
import { OrganizationPermissions } from '@/src/features/organizations/sharing/components/OrganizationPermissions'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import {
  getThemeMode,
  setThemeMode,
  type ThemeMode,
} from '@/src/shared/config/unistyles'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { SegmentedControl } from '@/src/shared/ui/atoms/SegmentedControl'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { visiblePhotoToggles } from '@/src/features/settings/config/photoToggles'
import {
  CAPTURE_PRIORITY_SETTINGS,
  type CapturePriority,
} from '@/src/features/settings/config/capturePriority'
import {
  getHapticsEnabled,
  selectionHaptic,
  setHapticsEnabled,
} from '@/src/shared/lib/haptics'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { useChangeEmail } from '@/src/features/auth/hooks/useChangeEmail'
import { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { useProviderSwitch } from '@/src/features/auth/hooks/useProviderSwitch'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import {
  APP_VERSION,
  DELETE_ACCOUNT_URL,
  DELETE_USER_DATA_URL,
  FEATURE_FLAGS,
} from '@/src/shared/config/constants'
import { useAccountDeletion } from '@/src/workflows/account-deletion/hooks/useAccountDeletion'
import { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'
import { AccountDeletionDialogs } from './AccountDeletionDialogs'
import { PasswordResetDialog } from './PasswordResetDialog'
import { ProviderSwitchDialog } from './ProviderSwitchDialog'
import { UserDataDeletionDialogs } from './UserDataDeletionDialogs'
import { router } from 'expo-router'
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText'
import { Fragment, useState } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './index.styles'

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: settingsCopy.themeSystem },
  { value: 'light', label: settingsCopy.themeLight },
  { value: 'dark', label: settingsCopy.themeDark },
]

const CAPTURE_PRIORITY_OPTIONS: {
  value: CapturePriority
  label: string
}[] = [
  { value: 'speed', label: settingsCopy.capturePrioritySpeed },
  { value: 'balanced', label: settingsCopy.capturePriorityBalanced },
  { value: 'quality', label: settingsCopy.capturePriorityQuality },
]

const VISIBLE_TOGGLES = visiblePhotoToggles(FEATURE_FLAGS, Platform.OS)
const PHOTO_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => !toggle.flag)
const DEVELOPER_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => toggle.flag)

const PROVIDER_NAMES = {
  google: authCopy.providerNameGoogle,
  apple: authCopy.providerNameApple,
  facebook: authCopy.providerNameFacebook,
} as const

const CAPTURE_PRIORITY_PLATFORMS = ['android', 'ios']

export default function SettingsScreen() {
  const { theme } = useUnistyles()
  const organizationsEnabled = useOrganizationsEnabled()
  const [themeMode, setSelectedThemeMode] = useState<ThemeMode>(getThemeMode)
  const [hapticsOn, setHapticsOn] = useState(getHapticsEnabled)
  // Like every setting here, this applies at once.
  const toggleHaptics = (next: boolean) => {
    setHapticsEnabled(next)
    setHapticsOn(next)
    selectionHaptic()
  }
  // Email updates are an opt-in kept in the consent store; like the theme and
  // haptics, a change applies at once.
  const emailOptIn = useConsentStore((s) => s.emailOptIn === true)
  const accountEmail = useAuthStore((s) => s.user?.email)
  const signedIn = useAuthStore((s) => s.user !== null)
  const changeEmail = useChangeEmail()
  const passwordReset = usePasswordReset()
  const providerSwitch = useProviderSwitch()
  const signInProvider = providerSwitch.provider
  const deletion = useAccountDeletion()
  const userDataDeletion = useUserDataDeletion()
  const settings = useSettingsStore((s) => s.settings)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const updateSettings = useSettingsStore((s) => s.updateSettings)
  const capturePriority = settings.camera_max_detail
    ? settings.camera_motion_priority
      ? 'balanced'
      : 'quality'
    : 'speed'
  const showCapturePriority =
    FEATURE_FLAGS.experimentalCamera &&
    CAPTURE_PRIORITY_PLATFORMS.includes(Platform.OS)

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AmbientBackground />
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.header}>
            <Text style={styles.title}>{navigationCopy.settings}</Text>
          </View>

          <GlassSurface kind="card" style={styles.card}>
            <Text style={styles.cardTitle}>{settingsCopy.appearance}</Text>
            <SegmentedControl
              label={settingsCopy.theme}
              options={THEME_OPTIONS}
              value={themeMode}
              required
              onChange={(next) => {
                if (!next) return // never: required
                setThemeMode(next)
                setSelectedThemeMode(next)
              }}
              accessibilityLabel={settingsCopy.theme}
            />
          </GlassSurface>

          {/* STYLE-4: the label names the setting; no line explaining it. */}
          <GlassSurface kind="card" style={styles.card}>
            <ToggleRow
              label={settingsCopy.hapticFeedback}
              value={hapticsOn}
              onValueChange={toggleHaptics}
            />
          </GlassSurface>

          <GlassSurface kind="card" style={styles.card}>
            <Text style={styles.cardTitle}>{settingsCopy.communications}</Text>
            {FEATURE_FLAGS.emailUpdates && (
              <>
                <ToggleRow
                  label={settingsCopy.emailUpdates}
                  value={emailOptIn}
                  onValueChange={saveEmailOptIn}
                />
                <View style={styles.divider} />
              </>
            )}
            <Text style={styles.hint}>
              {formatCopy(settingsCopy.yourEmailTemplate, {
                email: accountEmail ?? commonCopy.notAvailable,
              })}
            </Text>
            {!accountEmail && (
              <TextButton
                onPress={changeEmail.openPrompt}
                disabled={changeEmail.busy}
              >
                {authCopy.addEmail}
              </TextButton>
            )}
          </GlassSurface>

          {organizationsEnabled && (
            <>
              <TextButton onPress={() => router.push('/organizations')}>
                {organizationCopy.membership.title}
              </TextButton>
              <SharingSettings />
              <OrganizationPermissions />
            </>
          )}

          <GlassSurface kind="card" style={styles.card}>
            <Text style={styles.cardTitle}>{settingsCopy.photos}</Text>
            {[
              { title: settingsCopy.photos, toggles: PHOTO_TOGGLES },
              { title: settingsCopy.developer, toggles: DEVELOPER_TOGGLES },
            ].map(
              ({ title, toggles }) =>
                toggles.length > 0 && (
                  <View key={title} style={styles.toggleGroup}>
                    {title === settingsCopy.developer && (
                      <Text style={styles.groupTitle}>{title}</Text>
                    )}
                    {toggles.map(({ key, label }, i) => (
                      <Fragment key={key}>
                        {i > 0 && <View style={styles.divider} />}
                        <ToggleRow
                          label={label}
                          value={settings[key]}
                          onValueChange={(value) => updateSetting(key, value)}
                        />
                      </Fragment>
                    ))}
                  </View>
                ),
            )}
            {showCapturePriority && (
              <SegmentedControl
                label={settingsCopy.capturePriority}
                options={CAPTURE_PRIORITY_OPTIONS}
                value={capturePriority}
                required
                singleRow
                onChange={(next) => {
                  if (!next) return
                  updateSettings(CAPTURE_PRIORITY_SETTINGS[next])
                }}
                accessibilityLabel={settingsCopy.capturePriority}
              />
            )}
          </GlassSurface>

          <GlassSurface kind="card" style={styles.card}>
            <Text style={styles.cardTitle}>{commonCopy.brand}</Text>
            <Text style={styles.subtitle}>
              {formatCopy(settingsCopy.versionTemplate, {
                version: APP_VERSION,
              })}
            </Text>
            <View style={styles.divider} />
            <TextButton
              onPress={() => router.push('/data-agreement')}
              accessibilityRole="link"
              icon={
                <FileTextIcon
                  size={theme.iconSize.md}
                  color={theme.colors.accent}
                />
              }
            >
              {settingsCopy.dataPolicy}
            </TextButton>
          </GlassSurface>

          {signedIn && passwordReset.method && (
            <GlassSurface kind="card" style={styles.card}>
              <Text style={styles.cardTitle}>{settingsCopy.signIn}</Text>
              {signInProvider ? (
                <>
                  <Text style={styles.subtitle}>
                    {formatCopy(settingsCopy.signedInWithTemplate, {
                      provider: PROVIDER_NAMES[signInProvider],
                    })}
                  </Text>
                  {providerSwitch.available ? (
                    <AppButton
                      variant="secondary"
                      onPress={providerSwitch.open}
                    >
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
          {/* Rare and destructive: last, in their own cards. */}
          {DELETE_USER_DATA_URL && signedIn && (
            <GlassSurface kind="card" style={styles.card}>
              <Text style={styles.cardTitle}>{settingsCopy.yourData}</Text>
              <AppButton variant="danger" onPress={userDataDeletion.open}>
                {settingsCopy.deleteMyData}
              </AppButton>
            </GlassSurface>
          )}
          {DELETE_ACCOUNT_URL && signedIn && (
            <GlassSurface kind="card" style={styles.card}>
              <Text style={styles.cardTitle}>{settingsCopy.account}</Text>
              <AppButton variant="danger" onPress={deletion.open}>
                {settingsCopy.deleteAccount}
              </AppButton>
            </GlassSurface>
          )}
        </View>
      </ScrollView>
      {changeEmail.promptOpen && (
        <DialogShell
          title={authCopy.addEmailTitle}
          onRequestClose={changeEmail.closePrompt}
        >
          <TextField
            label={authCopy.email}
            placeholder={authCopy.email}
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
            value={changeEmail.newEmail}
            onChangeText={changeEmail.setNewEmail}
          />
          <ButtonRow>
            <AppButton variant="secondary" onPress={changeEmail.closePrompt}>
              {commonCopy.cancel}
            </AppButton>
            <AppButton
              onPress={() => {
                changeEmail.closePrompt()
                void changeEmail.submit()
              }}
              disabled={changeEmail.busy || !changeEmail.newEmail.trim()}
              loading={changeEmail.busy}
            >
              {authCopy.sendVerificationLink}
            </AppButton>
          </ButtonRow>
        </DialogShell>
      )}
      <PasswordResetDialog reset={passwordReset} />
      <ProviderSwitchDialog providerSwitch={providerSwitch} />
      <AccountDeletionDialogs deletion={deletion} />
      <UserDataDeletionDialogs deletion={userDataDeletion} />
    </KeyboardAvoidingView>
  )
}
