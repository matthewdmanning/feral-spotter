import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  card: {
    borderRadius: theme.radius.xl,
  },
  plainCard: {
    borderWidth: theme.borderWidth.control,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.xl,
  },
  pressed: { opacity: theme.opacity.pressed },
  row: {
    padding: theme.layout.cardPadding,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  leftStacked: { flexDirection: 'row' },
  rightStacked: { flexDirection: 'row', alignItems: 'center' },
  left: {
    alignItems: 'center',
    gap: theme.spacing.xs,
    minWidth: theme.controlHeight.control,
  },
  catCount: { ...theme.textVariants.caption, color: theme.colors.muted },
  // Left-aligned so the date starts at the same edge on every card, rather
  // than floating to wherever its width centres it.
  centre: { flex: 1, alignItems: 'flex-start' },
  datetime: { ...theme.textVariants.labelSmall, color: theme.colors.text },
  right: { alignItems: 'flex-end', gap: theme.spacing.xs },
  photoCount: { ...theme.textVariants.caption, color: theme.colors.muted },
  upload: {
    ...theme.textVariants.caption,
    color: theme.colors.muted,
    paddingHorizontal: theme.layout.cardPadding,
    paddingBottom: theme.spacing.xs,
  },
  status: { ...theme.textVariants.caption, fontFamily: theme.fonts.bold },
}))
