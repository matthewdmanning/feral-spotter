import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useSettingsSummaries } from '@/src/features/settings/hooks/useSettingsSummaries'
import { APP_VERSION } from '@/src/shared/config/constants'
import {
  commonCopy,
  formatCopy,
  navigationCopy,
} from '@/src/shared/config/text'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { LinkRow } from '@/src/shared/ui/molecules/LinkRow'
import { router, type Href } from 'expo-router'
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck'
import { SlidersHorizontalIcon } from 'phosphor-react-native/src/icons/SlidersHorizontal'
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle'
import type { ComponentType } from 'react'
import { View } from 'react-native'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

type Summaries = ReturnType<typeof useSettingsSummaries>

interface SettingsSection {
  href: Href
  /** Matches the title of the page it opens. */
  label: string
  summary: keyof Summaries
  Icon: ComponentType<{ size: number; color: string }>
}

const SECTIONS: SettingsSection[] = [
  {
    href: '/settings/account',
    label: navigationCopy.settingsAccount,
    summary: 'account',
    Icon: UserCircleIcon,
  },
  {
    href: '/settings/privacy',
    label: navigationCopy.settingsPrivacy,
    summary: 'privacy',
    Icon: ShieldCheckIcon,
  },
  {
    href: '/settings/preferences',
    label: navigationCopy.settingsPreferences,
    summary: 'preferences',
    Icon: SlidersHorizontalIcon,
  },
]

/**
 * The Settings tab: one card of page rows, each with its current value, and
 * the app's name and version as a footer.
 */
export default function SettingsScreen() {
  const summaries = useSettingsSummaries()
  return (
    <SettingsPage title={navigationCopy.settings}>
      <GlassSurface kind="card" style={styles.card}>
        {SECTIONS.map(({ href, label, summary, Icon }) => (
          <LinkRow
            key={label}
            label={label}
            summary={summaries[summary]}
            Icon={Icon}
            onPress={() => router.navigate(href)}
          />
        ))}
      </GlassSurface>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {formatCopy(settingsCopy.versionFooterTemplate, {
            app: commonCopy.brand,
            version: APP_VERSION,
          })}
        </Text>
      </View>
    </SettingsPage>
  )
}
