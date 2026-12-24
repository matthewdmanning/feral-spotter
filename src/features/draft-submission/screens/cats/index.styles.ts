import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flex: 1 },
  inner: {
    paddingHorizontal: theme.layout.gutter,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  // Bounded on tablets and foldables, so a row does not run edge to edge.
  form: {
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
    gap: theme.spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { ...theme.textVariants.title, color: theme.colors.text },
  // Groups sit further apart than the items inside them: 16 + 8 = 24dp
  // (layout.sectionGap) above the actions, 12dp between them.
  actions: { gap: theme.layout.stackGap, marginTop: theme.spacing.sm },
}))
