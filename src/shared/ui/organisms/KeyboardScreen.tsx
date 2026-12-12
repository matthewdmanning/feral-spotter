/**
 * shared/ui/organisms/KeyboardScreen.tsx
 *
 * A form screen's frame: the ambient backdrop and a scroll column that moves
 * clear of the keyboard. One place for the platform's avoiding behavior, so
 * every form screen gets it the same way.
 */

import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'

/** iOS pads above the keyboard; Android resizes the frame. */
const BEHAVIOR = Platform.OS === 'ios' ? 'padding' : 'height'

interface KeyboardScreenProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  scrollStyle?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  /** The height of anything above the frame, such as a stack header. */
  keyboardVerticalOffset?: number
  /** Drawn above the scroll column, such as dialogs. */
  overlay?: ReactNode
}

export function KeyboardScreen({
  children,
  style,
  scrollStyle,
  contentContainerStyle,
  keyboardVerticalOffset = 0,
  overlay,
}: KeyboardScreenProps) {
  return (
    <KeyboardAvoidingView
      style={style}
      behavior={BEHAVIOR}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <AmbientBackground />
      <ScrollView
        style={scrollStyle}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {overlay}
    </KeyboardAvoidingView>
  )
}
