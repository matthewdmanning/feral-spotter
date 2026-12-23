import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme, rt) => ({
  // Rendered inside RN's Modal, full-bleed over the annotate screen. No scrim:
  // the screen's ringed controls are the step's visual (#601). In landscape the
  // card sits to one side, clear of the centered box.
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: rt.screen.width > rt.screen.height ? 'flex-start' : 'center',
    paddingHorizontal: theme.layout.gutter,
    paddingBottom: rt.insets.bottom + theme.spacing.md,
    paddingTop: rt.insets.top + theme.spacing.md,
  },
  backdropTop: { justifyContent: 'flex-start' },
  // Opaque: it sits on an arbitrary photo, where glass could not hold contrast.
  card: {
    backgroundColor: theme.colors.surface,
    boxShadow: theme.depth.raised,
    borderRadius: theme.radius.xxl,
    padding: theme.spacing.xl,
    width: '100%',
    maxWidth: 360,
    maxHeight: '100%',
  },
  cardScroll: { flexGrow: 0 },
  cardContent: { gap: theme.spacing.md },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counter: { ...theme.textVariants.caption, color: theme.colors.highlight },
  title: { ...theme.textVariants.heading, color: theme.colors.text },
  body: { ...theme.textVariants.body, color: theme.colors.muted },
}))
