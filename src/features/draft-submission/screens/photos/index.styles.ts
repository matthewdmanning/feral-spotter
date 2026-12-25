import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme, rt) => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flex: 1 },
  scrollContent: {
    padding: theme.layout.gutter,
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: theme.spacing.lg,
  },
  tile: { width: '48%', gap: theme.spacing.xs },
  photo: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: theme.radius.xl,
  },
  empty: {
    ...theme.textVariants.body,
    color: theme.colors.muted,
    textAlign: 'center',
  },
  bottomActions: {
    paddingHorizontal: theme.layout.gutter,
    // Pinned below the scroll area, so it clears the system bar itself.
    paddingBottom: rt.insets.bottom + theme.spacing.xl,
    paddingTop: theme.spacing.sm,
  },
}))
