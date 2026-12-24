import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme, rt) => ({
  root: { flex: 1, backgroundColor: theme.colors.background },
  topBar: {
    paddingHorizontal: theme.layout.gutter,
    // #187: annotate is a fullScreenModal with headerShown off, edge-to-edge
    // — with no top inset the OS status-bar strip overlapped topRow's
    // content, including the remove-photo button, so touches there hit the
    // status bar instead of the button.
    paddingTop: rt.insets.top + theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    zIndex: 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counter: { ...theme.textVariants.label, color: theme.colors.text },
  removeBtn: {
    width: theme.controlHeight.touchTarget,
    height: theme.controlHeight.touchTarget,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  // iOS wrappers for the back swipe: same stacking and shrinking as the bars.
  topBarSwipe: { zIndex: 2 },
  actionSwipe: { flexShrink: 1 },
  dot: { height: theme.spacing.sm, borderRadius: theme.radius.full },
  carousel: { flex: 1, backgroundColor: theme.colors.background },
  actionScroll: {
    flexGrow: 0,
    maxHeight: theme.layout.annotationActionAreaMaxHeight,
  },
  bottomBar: {
    gap: theme.layout.stackGap,
    paddingHorizontal: theme.layout.gutter,
    paddingTop: theme.spacing.md,
    // Mirrors topBar above: with no bottom inset the gesture-navigation bar
    // was drawn over the nav buttons, so touches near the bottom edge hit
    // the system bar instead of the button.
    paddingBottom: rt.insets.bottom + theme.spacing.md,
    zIndex: 2,
  },
  // Tutorial ring (#601): a shadow, so ringing the button moves nothing.
  highlightRing: {
    borderRadius: theme.radius.full,
    boxShadow: `0 0 0 ${theme.cropFrame.highlightStroke}px ${theme.colors.highlight}`,
  },
  // #375: the reason "← Previous" is disabled.
  disabledReason: {
    ...theme.textVariants.bodySmall,
    color: theme.colors.muted,
    textAlign: 'center',
    paddingHorizontal: theme.layout.gutter,
  },
}))
