/**
 * shared/ui/organisms/KeyboardScreen.tsx
 *
 * A form screen's frame: the ambient backdrop and a scroll column that keeps
 * the focused field clear of the keyboard. One place for keyboard handling,
 * so every form screen gets it the same way.
 *
 * react-native-keyboard-controller tracks the keyboard frame by frame on
 * both platforms, edge-to-edge Android included, and scrolls the focused
 * input into view. It measures the input in window space, so a stack
 * header above the frame needs no offset. Needs KeyboardProvider at the
 * root (AppProviders).
 */

import type { ReactNode } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useUnistyles } from 'react-native-unistyles'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'

interface KeyboardScreenProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  scrollStyle?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  /** Drawn above the scroll column, such as dialogs. */
  overlay?: ReactNode
  /** Pinned below the scroll column, such as a Save and Cancel row. */
  footer?: ReactNode
  /** False while a drag inside the column owns the gesture. */
  scrollEnabled?: boolean
}

export function KeyboardScreen({
  children,
  style,
  scrollStyle,
  contentContainerStyle,
  overlay,
  footer,
  scrollEnabled = true,
}: KeyboardScreenProps) {
  const { theme } = useUnistyles()
  return (
    <View style={style}>
      <AmbientBackground />
      <KeyboardAwareScrollView
        style={scrollStyle}
        contentContainerStyle={contentContainerStyle}
        bottomOffset={theme.spacing.lg}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={scrollEnabled}
      >
        {children}
      </KeyboardAwareScrollView>
      {footer}
      {overlay}
    </View>
  )
}
