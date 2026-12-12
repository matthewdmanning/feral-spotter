import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { APP_VERSION } from '@/src/shared/config/constants'
import {
  commonCopy,
  formatCopy,
  navigationCopy,
} from '@/src/shared/config/text'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { router, type Href } from 'expo-router'
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight'
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck'
import { SlidersHorizontalIcon } from 'phosphor-react-native/src/icons/SlidersHorizontal'
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle'
import { Fragment, type ComponentType } from 'react'
import { Pressable, View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

interface SettingsSection {
  href: Href
  label: string
  Icon: ComponentType<{ size: number; color: string }>
}

const SECTIONS: SettingsSection[] = [
  {
    href: '/settings/account',
    label: navigationCopy.settingsAccount,
    Icon: UserCircleIcon,
  },
  {
    href: '/settings/privacy',
    label: navigationCopy.settingsPrivacy,
    Icon: ShieldCheckIcon,
  },
  {
    href: '/settings/preferences',
    label: navigationCopy.settingsPreferences,
    Icon: SlidersHorizontalIcon,
  },
]

/** The Settings tab: one card that opens each Settings page. */
export default function SettingsScreen() {
  const { theme } = useUnistyles()
  return (
    <SettingsPage title={navigationCopy.settings}>
      <GlassSurface kind="card" style={styles.card}>
        {SECTIONS.map(({ href, label, Icon }, i) => (
          <Fragment key={label}>
            {i > 0 && <View style={styles.divider} />}
            <Pressable
              onPress={() => {
                selectionHaptic()
                router.navigate(href)
              }}
              accessibilityRole="link"
              accessibilityLabel={label}
              style={({ pressed }) => [
                styles.linkRow,
                pressed && styles.linkRowPressed,
              ]}
            >
              <Icon size={theme.iconSize.lg} color={theme.colors.accent} />
              <Text style={styles.linkLabel}>{label}</Text>
              <CaretRightIcon
                size={theme.iconSize.sm}
                color={theme.colors.muted}
              />
            </Pressable>
          </Fragment>
        ))}
      </GlassSurface>

      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {commonCopy.brand}
        </Text>
        <Text style={styles.subtitle}>
          {formatCopy(settingsCopy.versionTemplate, { version: APP_VERSION })}
        </Text>
      </GlassSurface>
    </SettingsPage>
  )
}
