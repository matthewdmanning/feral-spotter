import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useUserDataExport } from '@/src/workflows/user-data-export/hooks/useUserDataExport'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { OrganizationPermissions } from '@/src/features/organizations/sharing/components/OrganizationPermissions'
import { SharingSettings } from '@/src/features/organizations/sharing/components/SharingSettings'
import { publishedPolicies } from '@/src/features/settings/config/policies'
import { openPolicy } from '@/src/features/settings/lib/openPolicy'
import { navigationCopy } from '@/src/shared/config/text'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'
import { router } from 'expo-router'
import { ArrowSquareOutIcon } from 'phosphor-react-native/src/icons/ArrowSquareOut'
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText'
import { useUnistyles } from 'react-native-unistyles'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { UserDataDeletionDialogs } from '@/src/features/settings/components/UserDataDeletionDialogs'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

/** Published policies, each shown once its page exists. */
const PUBLISHED_POLICIES = publishedPolicies()

/**
 * What happens to the user's data: policies, analytics, sharing, download
 * and Delete My Data.
 */
export default function PrivacyScreen() {
  const { theme } = useUnistyles()
  const organizationsEnabled = useOrganizationsEnabled()
  const signedIn = useAuthStore((s) => s.user !== null)
  // The account's own choice; a change applies at once and is recorded.
  const analyticsOn = useConsentStore((s) => s.analyticsAccepted === true)
  const setAnalyticsAccepted = useConsentStore((s) => s.setAnalyticsAccepted)
  const userDataDeletion = useUserDataDeletion()
  const dataExport = useUserDataExport()

  return (
    <SettingsPage
      overlay={<UserDataDeletionDialogs deletion={userDataDeletion} />}
    >
      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.policies}
        </Text>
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
      </GlassSurface>

      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.analytics}
        </Text>
        <ToggleRow
          label={settingsCopy.usageAnalytics}
          value={analyticsOn}
          onValueChange={setAnalyticsAccepted}
        />
      </GlassSurface>

      {organizationsEnabled && (
        <>
          <SharingSettings />
          <OrganizationPermissions />
        </>
      )}

      {/* Rare: last. Download first; the destructive action at the end. */}
      {signedIn && (dataExport.available || userDataDeletion.available) && (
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
    </SettingsPage>
  )
}
