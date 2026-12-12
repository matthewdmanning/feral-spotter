import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useUserDataExport } from '@/src/workflows/user-data-export/hooks/useUserDataExport'
import { publishedPolicies } from '@/src/features/settings/config/policies'
import { openPolicy } from '@/src/features/settings/lib/openPolicy'
import { navigationCopy } from '@/src/shared/config/text'
import { useAnalyticsChoice } from '@/src/features/settings/hooks/useAnalyticsChoice'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'
import { router } from 'expo-router'
import { ArrowSquareOutIcon } from 'phosphor-react-native/src/icons/ArrowSquareOut'
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText'
import { View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { UserDataDeletionDialogs } from '@/src/features/settings/components/UserDataDeletionDialogs'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

/** Published policies, each shown once its page exists. */
const PUBLISHED_POLICIES = publishedPolicies()

/**
 * What happens to the user's data: the analytics choice, then download and
 * Delete My Data, then the policies as footer links. Organization sharing
 * lives with Organizations (Organization Sharing).
 */
export default function PrivacyScreen() {
  const { theme } = useUnistyles()
  const analytics = useAnalyticsChoice()
  const userDataDeletion = useUserDataDeletion()
  const dataExport = useUserDataExport()

  return (
    <SettingsPage
      overlay={<UserDataDeletionDialogs deletion={userDataDeletion} />}
    >
      {/* One setting: its label names it, so the card needs no heading. */}
      <GlassSurface kind="card" style={styles.card}>
        <ToggleRow
          label={settingsCopy.usageAnalytics}
          value={analytics.on}
          onValueChange={analytics.setOn}
        />
      </GlassSurface>

      {/* Rare: last. Download first; the destructive action at the end. */}
      {(dataExport.available || userDataDeletion.available) && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {settingsCopy.yourData}
          </Text>
          {dataExport.available && (
            <AppButton
              variant="secondary"
              onPress={() => void dataExport.download()}
              loading={dataExport.exporting}
            >
              {settingsCopy.downloadMyData}
            </AppButton>
          )}
          {userDataDeletion.available && (
            <AppButton variant="danger" onPress={userDataDeletion.open}>
              {settingsCopy.deleteMyData}
            </AppButton>
          )}
        </GlassSurface>
      )}

      {/* Documents, not settings: footer links under a divider. */}
      <View style={styles.footer}>
        <TextButton
          onPress={() => router.navigate('/data-agreement')}
          accessibilityRole="link"
          icon={
            <FileTextIcon
              size={theme.iconSize.md}
              color={theme.colors.accent}
            />
          }
        >
          {navigationCopy.agreement}
        </TextButton>
        {/* Hidden until the policies are published (`publishedPolicies`). */}
        {PUBLISHED_POLICIES.map(({ label, url }) => (
          <TextButton
            key={label}
            onPress={() => void openPolicy(url)}
            accessibilityRole="link"
            icon={
              <ArrowSquareOutIcon
                size={theme.iconSize.md}
                color={theme.colors.accent}
              />
            }
          >
            {label}
          </TextButton>
        ))}
      </View>
    </SettingsPage>
  )
}
