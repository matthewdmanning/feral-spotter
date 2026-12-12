import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme, rt) => ({
  // Headerless screen (app/_layout.tsx: headerShown: false).
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingTop: rt.insets.top,
    paddingBottom: rt.insets.bottom,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.layout.gutter,
    paddingVertical: theme.layout.sectionGap,
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
    gap: theme.spacing.lg,
  },
  title: {
    ...theme.textVariants.heading,
    color: theme.colors.text,
    textAlign: 'center',
  },
  // Wider than a label-to-field gap, so each label reads with its own field.
  fields: { gap: theme.spacing.lg },
}))
