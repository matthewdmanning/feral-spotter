import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useUserDataExport } from '@/src/workflows/user-data-export/hooks/useUserDataExport'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { OrganizationPermissions } from '@/src/features/organizations/sharing/components/OrganizationPermissions'
import { SharingSettings } from '@/src/features/organizations/sharing/components/SharingSettings'
import {
  DATA_POLICY_URL,
  DELETE_USER_DATA_URL,
  FEATURE_FLAGS,
  PRIVACY_POLICY_URL,
} from '@/src/shared/config/constants'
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
import { Linking } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { UserDataDeletionDialogs } from '@/src/features/settings/components/UserDataDeletionDialogs'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

/** Published policies, each shown once its page exists. */
const PUBLISHED_POLICIES: { label: string; url: string }[] =
  FEATURE_FLAGS.publishedPolicies
    ? (
        [
          [settingsCopy.privacyPolicy, PRIVACY_POLICY_URL],
          [settingsCopy.dataPolicy, DATA_POLICY_URL],
        ] as const
      ).flatMap(([label, url]) => (url ? [{ label, url }] : []))
    : []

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
          onPress={() => router.push('/data-agreement')}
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
            onPress={() => void Linking.openURL(url)}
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
      {signedIn && (dataExport.available || DELETE_USER_DATA_URL) && (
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
          {DELETE_USER_DATA_URL && (
            <AppButton variant="danger" onPress={userDataDeletion.open}>
              {settingsCopy.deleteMyData}
            </AppButton>
          )}
        </GlassSurface>
      )}
    </SettingsPage>
  )
}
