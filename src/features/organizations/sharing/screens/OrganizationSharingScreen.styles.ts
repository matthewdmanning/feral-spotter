import { StyleSheet } from 'react-native-unistyles'

// The frame of a pushed page, as the Settings pages draw theirs: gutters,
// a header above, cards spaced by the section gap, a readable max width.
export const styles = StyleSheet.create((theme, rt) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.layout.gutter,
  },
  scroll: { flex: 1 },
  content: {
    gap: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: rt.insets.bottom + theme.spacing.xxl,
    width: '100%',
    alignSelf: 'center',
    maxWidth: { xs: '100%', md: theme.layout.contentMaxWidth },
  },
}))
