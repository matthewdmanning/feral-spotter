import { PLACE_SEARCH_MAX_HEIGHT } from '@/src/shared/config/constants'
import { StyleSheet } from 'react-native-unistyles'

export const styles = StyleSheet.create((theme) => ({
  // Above the map, not over it: the pin and Google's logo stay uncovered.
  root: {
    maxHeight: PLACE_SEARCH_MAX_HEIGHT,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  status: {
    ...theme.textVariants.bodySmall,
    color: theme.colors.muted,
    marginTop: theme.spacing.sm,
  },
  results: {
    flexShrink: 1,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
  },
  list: { flexGrow: 0, flexShrink: 1 },
  row: {
    minHeight: theme.controlHeight.control,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  rowText: { ...theme.textVariants.bodySmall, color: theme.colors.text },
  // Google's size and color rules for its text attribution.
  attribution: {
    ...theme.textVariants.caption,
    color: theme.colors.googleAttribution,
    alignSelf: 'flex-end',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
}))
