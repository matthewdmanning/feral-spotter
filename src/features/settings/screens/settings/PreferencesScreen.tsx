import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { visiblePhotoToggles } from '@/src/features/settings/config/photoToggles'
import {
  CAPTURE_PRIORITY_SETTINGS,
  type CapturePriority,
} from '@/src/features/settings/config/capturePriority'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import {
  getThemeMode,
  setThemeMode,
  type ThemeMode,
} from '@/src/shared/config/unistyles'
import {
  getHapticsEnabled,
  selectionHaptic,
  setHapticsEnabled,
} from '@/src/shared/lib/haptics'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { SegmentedControl } from '@/src/shared/ui/atoms/SegmentedControl'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ToggleRow } from '@/src/shared/ui/molecules/ToggleRow'
import { Fragment, useState } from 'react'
import { Platform, View } from 'react-native'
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

const VISIBLE_TOGGLES = visiblePhotoToggles(FEATURE_FLAGS, Platform.OS)
const PHOTO_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => !toggle.flag)
const DEVELOPER_TOGGLES = VISIBLE_TOGGLES.filter((toggle) => toggle.flag)

const CAPTURE_PRIORITY_PLATFORMS = ['android', 'ios']

/** Device preferences: look and feel, and photo capture. Each applies at once. */
export default function PreferencesScreen() {
  const [themeMode, setSelectedThemeMode] = useState<ThemeMode>(getThemeMode)
  const [hapticsOn, setHapticsOn] = useState(getHapticsEnabled)
  const toggleHaptics = (next: boolean) => {
    setHapticsEnabled(next)
    setHapticsOn(next)
    selectionHaptic()
  }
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
    <SettingsPage>
      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.appearance}
        </Text>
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
        <View style={styles.divider} />
        {/* STYLE-4: the label names the setting; no line explaining it. */}
        <ToggleRow
          label={settingsCopy.hapticFeedback}
          value={hapticsOn}
          onValueChange={toggleHaptics}
        />
      </GlassSurface>

      <GlassSurface kind="card" style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {settingsCopy.photos}
        </Text>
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
    </SettingsPage>
  )
}
