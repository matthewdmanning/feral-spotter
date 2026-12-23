import { StyleSheet } from 'react-native-unistyles'
import { fieldSurface } from '@/src/shared/ui/atoms/TextField.styles'

export const styles = StyleSheet.create((theme) => ({
  // The basis is the content's width. Growing shares out what is left of a
  // row; shrinking keeps a long field inside a narrow one.
  field: {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: '100%',
    gap: theme.spacing.sm,
  },
  label: { ...theme.textVariants.labelSmall, color: theme.colors.muted },
  // Fills the field, so triggers in one row stay level when a label wraps.
  trigger: {
    ...fieldSurface(theme),
    marginTop: 'auto',
    paddingHorizontal: theme.spacing.md,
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
