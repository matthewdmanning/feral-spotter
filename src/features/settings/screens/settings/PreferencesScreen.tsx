import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { usePreferences } from '@/src/features/settings/hooks/usePreferences'
import type { CapturePriority } from '@/src/features/settings/config/capturePriority'
import type { ThemeMode } from '@/src/shared/config/unistyles'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { SegmentedControl } from '@/src/shared/ui/atoms/SegmentedControl'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { Fragment } from 'react'
import { View } from 'react-native'
import { SettingsPage } from '@/src/features/settings/components/SettingsPage'
import { styles } from '@/src/features/settings/components/settingsPage.styles'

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

/** Device preferences: look and feel, and photo capture. Each applies at once. */
export default function PreferencesScreen() {
  const preferences = usePreferences()
  const { settings, setToggle } = preferences

  return (
    <SettingsPage>
      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.appearance}
        </Text>
        <SegmentedControl
          label={settingsCopy.theme}
          options={THEME_OPTIONS}
          value={preferences.themeMode}
          required
          onChange={(next) => {
            if (next) preferences.setThemeMode(next) // never null: required
          }}
          accessibilityLabel={settingsCopy.theme}
        />
        <View style={styles.divider} />
        <ToggleRow
          label={settingsCopy.hapticFeedback}
          value={preferences.hapticsOn}
          onValueChange={preferences.setHaptics}
        />
      </GlassSurface>

      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.photos}
        </Text>
        {[
          { title: null, toggles: preferences.photoToggles },
          {
            title: settingsCopy.developer,
            toggles: preferences.developerToggles,
          },
        ].map(
          ({ title, toggles }) =>
            toggles.length > 0 && (
              <View key={title ?? 'photos'} style={styles.toggleGroup}>
                {title && <Text style={styles.groupTitle}>{title}</Text>}
                {toggles.map(({ key, label }, i) => (
                  <Fragment key={key}>
                    {i > 0 && <View style={styles.divider} />}
                    <ToggleRow
                      label={label}
                      value={settings[key]}
                      onValueChange={(value) => setToggle(key, value)}
                    />
                  </Fragment>
                ))}
              </View>
            ),
        )}
        {preferences.showCapturePriority && (
          <SegmentedControl
            label={settingsCopy.capturePriority}
            options={CAPTURE_PRIORITY_OPTIONS}
            value={preferences.capturePriority}
            required
            singleRow
            onChange={(next) => {
              if (next) preferences.setCapturePriority(next)
            }}
            accessibilityLabel={settingsCopy.capturePriority}
          />
        )}
      </GlassSurface>
    </SettingsPage>
  )
}
