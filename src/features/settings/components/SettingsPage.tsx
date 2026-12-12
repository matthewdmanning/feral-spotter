import { HeaderHeightContext } from 'expo-router/react-navigation'
import { Text } from '@/src/shared/ui/atoms/Text'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { Platform, View } from 'react-native'
import { useContext, type ReactNode } from 'react'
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
  const headerHeight = useContext(HeaderHeightContext) ?? 0
  styles.useVariants({ inTab: title !== undefined })
  return (
    <KeyboardScreen
      style={styles.root}
      scrollStyle={styles.scroll}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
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
