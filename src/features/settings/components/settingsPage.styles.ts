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
  body: { ...theme.textVariants.body, color: theme.colors.text },
  // Dividers mark groups, never single rows: one sits above a group heading
  // and above the footer. The card gap gives it room on each side.
  divider: {
    height: theme.borderWidth.control,
    backgroundColor: theme.colors.border,
  },
  // A group inside a card: its heading, then its rows, at the card's gap.
  group: { gap: theme.spacing.md },
  // Accent, as Android settings draw group headings; label size.
  groupTitle: { ...theme.textVariants.label, color: theme.colors.accent },
  // Below the last card: a divider, then plain text and links, no card.
  // 8dp between its 48dp link targets.
  footer: {
    gap: theme.spacing.sm,
    paddingTop: theme.spacing.lg,
    borderTopWidth: theme.borderWidth.control,
    borderTopColor: theme.colors.border,
  },
  footerText: { ...theme.textVariants.bodySmall, color: theme.colors.muted },
  dialogBody: { ...theme.textVariants.body, color: theme.colors.text },
}))
