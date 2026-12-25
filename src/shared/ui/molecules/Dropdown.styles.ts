import { StyleSheet } from 'react-native-unistyles'
import { fieldSurface } from '@/src/shared/ui/atoms/TextField.styles'

export const styles = StyleSheet.create((theme) => ({
  // Sized to content rather than stretching across leftover row width;
  // shrinking keeps a long label or option inside a narrow card.
  field: {
    flexGrow: 0,
    flexShrink: 1,
    maxWidth: '100%',
    alignItems: 'flex-start',
    gap: theme.spacing.xs,
  },
  label: { ...theme.textVariants.labelSmall, color: theme.colors.muted },
  // Sized to its longest option via `valueColumn`'s hidden sizer;
  // marginTop keeps triggers in one row level if a sibling label wraps.
  trigger: {
    ...fieldSurface(theme),
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: theme.controlHeight.touchTarget,
    marginTop: 'auto',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  valueColumn: { flexShrink: 1 },
  // Takes width, not height: it only sizes the field.
  sizer: { height: 0, overflow: 'hidden' },
  value: {
    ...theme.textVariants.body,
    color: theme.colors.text,
    flexShrink: 1,
  },
  placeholder: {
    ...theme.textVariants.body,
    color: theme.colors.muted,
    flexShrink: 1,
  },
  option: {
    minHeight: theme.controlHeight.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
  },
  optionSelected: { backgroundColor: theme.colors.selection },
  optionText: {
    ...theme.textVariants.body,
    color: theme.colors.text,
    flexShrink: 1,
  },
  optionTextOn: {
    ...theme.textVariants.body,
    color: theme.colors.selectionText,
    flexShrink: 1,
  },
}))
