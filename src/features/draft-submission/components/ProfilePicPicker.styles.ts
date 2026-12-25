import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  root: {
    borderRadius: theme.radius.xl,
    padding: theme.layout.cardPadding,
    gap: theme.spacing.sm,
  },
  label: { ...theme.textVariants.label, color: theme.colors.text },
  // The star badge hangs past each crop's bottom-right corner by `xs`; the
  // horizontal ScrollView clips its content, so the row pads to keep it in.
  row: {
    gap: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.xs,
    paddingRight: theme.spacing.xs,
  },
  option: { position: 'relative' },
  selected: { borderWidth: theme.borderWidth.selected },
  badge: {
    position: 'absolute',
    right: -theme.spacing.xs,
    bottom: -theme.spacing.xs,
    width: theme.iconSize.lg,
    height: theme.iconSize.lg,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modal: {
    flex: 1,
    backgroundColor: theme.colors.cameraBackground,
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.layout.gutter,
    paddingBottom: theme.spacing.sm,
    backgroundColor: theme.colors.onCameraScrim,
  },
  modalCounter: {
    ...theme.textVariants.label,
    color: theme.colors.onCamera,
  },
  modalClose: {
    minWidth: theme.controlHeight.touchTarget,
    minHeight: theme.controlHeight.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCarousel: {
    flex: 1,
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalFooter: {
    paddingHorizontal: theme.layout.gutter,
    paddingTop: theme.spacing.md,
    backgroundColor: theme.colors.onCameraScrim,
  },
  selectedPill: {
    minHeight: theme.controlHeight.control,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  selectedPillText: {
    ...theme.textVariants.label,
    color: theme.colors.accentText,
  },
}))
