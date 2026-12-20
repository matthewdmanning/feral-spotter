/**
 * shared/ui/molecules/LinkRow.tsx
 * A row that opens another screen in the app, announced as a button (a
 * link reads as leaving the app): optional icon, the screen's name, an
 * optional summary of its current value, and a caret. The label must match
 * the title of the screen it opens.
 */

import type { ComponentType } from 'react'
import { Pressable, View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight'
import { Text } from '@/src/shared/ui/atoms/Text'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { styles } from './LinkRow.styles'

interface LinkRowProps {
  label: string
  /** The current value behind the row, such as "Dark theme". */
  summary?: string
  Icon?: ComponentType<{ size: number; color: string }>
  onPress: () => void
}

export function LinkRow({ label, summary, Icon, onPress }: LinkRowProps) {
  const { theme } = useUnistyles()
  return (
    <Pressable
      onPress={() => {
        selectionHaptic()
        onPress()
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {Icon && <Icon size={theme.iconSize.lg} color={theme.colors.accent} />}
      <View style={styles.textGroup}>
        <Text style={styles.label}>{label}</Text>
        {summary ? <Text style={styles.summary}>{summary}</Text> : null}
      </View>
      <CaretRightIcon size={theme.iconSize.sm} color={theme.colors.muted} />
    </Pressable>
  )
}
