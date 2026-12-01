import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme, rt) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.layout.gutter,
    // The tab hub sits under the status bar; a pushed page under its header.
    variants: {
      inTab: {
        true: { paddingTop: rt.insets.top },
        false: { paddingTop: theme.spacing.lg },
      },
    },
  },
  scroll: { flex: 1 },
  // maxWidth keeps line length readable once there is room to stretch: past the
  // md breakpoint the cards stop widening and centre instead. Tracer for the
  // breakpoint convention documented in config/unistyles.ts.
  inner: {
    gap: theme.spacing.lg,
    variants: {
      inTab: {
        true: { paddingBottom: theme.spacing.xxl },
        false: { paddingBottom: rt.insets.bottom + theme.spacing.xxl },
      },
    },
    width: '100%',
    alignSelf: 'center',
    maxWidth: { xs: '100%', md: theme.layout.contentMaxWidth },
  },
  header: { gap: theme.spacing.xs, marginTop: theme.spacing.lg },
  title: { ...theme.textVariants.title, color: theme.colors.text },
  subtitle: { ...theme.textVariants.bodySmall, color: theme.colors.muted },
  card: {
    borderRadius: theme.radius.xl,
    padding: theme.layout.cardPadding,
    gap: theme.spacing.md,
  },
  cardTitle: { ...theme.textVariants.heading, color: theme.colors.text },
  hint: { ...theme.textVariants.bodySmall, color: theme.colors.muted },
  body: { ...theme.textVariants.body, color: theme.colors.text },
  // A labelled setting with a trailing action, like ToggleRow. At a large
  // font size the action wraps under the label instead of squeezing it.
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    minHeight: theme.controlHeight.touchTarget,
  },
  rowLabel: {
    ...theme.textVariants.label,
    color: theme.colors.text,
    flexShrink: 1,
  },
  // The card gap (12) plus this margin puts 16dp on each side of a divider.
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.xs,
  },
  // A row that opens a Settings page: icon, label, caret. One 48dp target.
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: theme.controlHeight.touchTarget,
  },
  linkRowPressed: { opacity: theme.opacity.pressed },
  linkLabel: {
    ...theme.textVariants.label,
    color: theme.colors.text,
    flex: 1,
  },
  toggleGroup: { gap: theme.spacing.md },
  groupTitle: { ...theme.textVariants.label, color: theme.colors.text },
  dialogBody: { ...theme.textVariants.body, color: theme.colors.text },
}))
