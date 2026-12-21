import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  // One 48dp target; minHeight, so the label and summary grow with the OS
  // font size. Same text roles as ToggleRow, so the two rows read alike.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: theme.controlHeight.touchTarget,
  },
  pressed: { opacity: theme.opacity.pressed },
  textGroup: { flex: 1, gap: theme.spacing.xs },
  label: { ...theme.textVariants.label, color: theme.colors.text },
  summary: { ...theme.textVariants.bodySmall, color: theme.colors.muted },
}))
