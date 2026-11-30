import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { OrganizationPermissions } from '@/src/features/organizations/sharing/components/OrganizationPermissions'
import { SharingSettings } from '@/src/features/organizations/sharing/components/SharingSettings'
import { DELETE_USER_DATA_URL } from '@/src/shared/config/constants'
import { navigationCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { useUserDataDeletion } from '@/src/workflows/user-data-deletion/hooks/useUserDataDeletion'
import { router } from 'expo-router'
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText'
import { useUnistyles } from 'react-native-unistyles'
import { SettingsPage } from './SettingsPage'
import { UserDataDeletionDialogs } from './UserDataDeletionDialogs'
import { styles } from './index.styles'

/** What happens to the user's data: policy, sharing, and Delete My Data. */
export default function PrivacyScreen() {
  const { theme } = useUnistyles()
  const organizationsEnabled = useOrganizationsEnabled()
  const signedIn = useAuthStore((s) => s.user !== null)
  const userDataDeletion = useUserDataDeletion()

  return (
    <SettingsPage
      overlay={<UserDataDeletionDialogs deletion={userDataDeletion} />}
    >
      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.dataPolicy}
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
      </GlassSurface>

      {organizationsEnabled && (
        <>
          <SharingSettings />
          <OrganizationPermissions />
        </>
      )}

      {/* Rare and destructive: last, in its own card. */}
      {DELETE_USER_DATA_URL && signedIn && (
        <GlassSurface kind="card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {settingsCopy.yourData}
          </Text>
          <AppButton variant="danger" onPress={userDataDeletion.open}>
            {settingsCopy.deleteMyData}
          </AppButton>
        </GlassSurface>
      )}
    </SettingsPage>
  )
}
