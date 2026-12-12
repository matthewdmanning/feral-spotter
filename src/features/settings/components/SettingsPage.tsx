import { Text } from '@/src/shared/ui/atoms/Text'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { View } from 'react-native'
import type { ReactNode } from 'react'
import { styles } from './settingsPage.styles'

interface SettingsPageProps {
  /** The tab hub draws its own title; pushed pages use the stack header. */
  title?: string
  children: ReactNode
  /** Dialogs, drawn above the scrolling cards. */
  overlay?: ReactNode
}

/** The shared frame of every Settings page: ambient backdrop and card column. */
export function SettingsPage({ title, children, overlay }: SettingsPageProps) {
  styles.useVariants({ inTab: title !== undefined })
  return (
    <KeyboardScreen
      style={styles.root}
      scrollStyle={styles.scroll}
      overlay={overlay}
    >
      <View style={styles.inner}>
        {title !== undefined && (
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
          </View>
        )}
        {children}
      </View>
    </KeyboardScreen>
  )
}
