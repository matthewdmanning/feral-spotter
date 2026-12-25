import { Text } from '@/src/shared/ui/atoms/Text'
import { Pressable, ActivityIndicator } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { LABEL_COLOR_KEY, styles } from './AppButton.styles'
import { tapHaptic } from '@/src/shared/lib/haptics'
import type { ReactNode } from 'react'

export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'warning' | 'danger'

// compact: tighter side padding for rows that hold three buttons.
export type ButtonSize = 'circle' | 'compact'

interface AppButtonProps {
  onPress: () => void
  children: string
  variant?: ButtonVariant
  size?: ButtonSize
  disabled?: boolean
  loading?: boolean
  icon?: ReactNode
  iconAfter?: ReactNode
  accessibilityLabel?: string
  flex1?: boolean
  /**
   * Makes the button a circle of this diameter (dp). Screen-dependent, so
   * the caller computes it; it implies size="circle".
   */
  diameter?: number
}

export function AppButton({
  onPress,
  children,
  variant = 'primary',
  size,
  disabled = false,
  loading = false,
  icon,
  iconAfter,
  accessibilityLabel,
  flex1 = false,
  diameter,
}: AppButtonProps) {
  styles.useVariants({
    variant,
    size: diameter != null ? 'circle' : size,
  })
  const { theme } = useUnistyles()
  const isDisabled = disabled || loading
  // The label's own color, so the spinner reads as the same "text" the
  // button would otherwise show, rather than the OS's theme-blind
  // ActivityIndicator default (green on Android, gray on iOS).
  const spinnerColor = theme.colors[LABEL_COLOR_KEY[variant]]

  return (
    <Pressable
      onPress={onPress}
      onPressIn={tapHaptic}
      disabled={isDisabled}
      accessibilityLabel={accessibilityLabel ?? children}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        flex1 && styles.flex1,
        isDisabled && styles.disabled,
        variant !== 'ghost' && {
          // The bevel is a gradient inset over the face: it reads as height.
          experimental_backgroundImage: pressed
            ? `${theme.gradients.bevelPressed}, ${theme.gradients[`${variant}Pressed`]}`
            : `${theme.gradients.bevel}, ${theme.gradients[variant]}`,
        },
        pressed && styles.pressed,
        diameter != null && {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
        },
      ]}
    >
      {/* While loading the spinner takes the icon's slot, a row child that
          shares the gap, so it never draws over the label. */}
      {loading ? <ActivityIndicator size="small" color={spinnerColor} /> : icon}
      <Text style={styles.label}>{children}</Text>
      {iconAfter}
    </Pressable>
  )
}
