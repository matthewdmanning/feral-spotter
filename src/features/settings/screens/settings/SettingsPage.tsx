import type { ReactNode } from 'react'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'
import { Text } from '@/src/shared/ui/atoms/Text'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { styles } from './index.styles'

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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AmbientBackground />
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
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
      </ScrollView>
      {overlay}
    </KeyboardAvoidingView>
  )
}
