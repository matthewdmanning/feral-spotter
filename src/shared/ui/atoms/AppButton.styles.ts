import { StyleSheet } from 'react-native-unistyles'

// Each variant's label color, as a theme color key. The label style and the
// loading spinner both read it, so a spinner always matches its label.
export const LABEL_COLOR_KEY = {
  primary: 'accentText',
  secondary: 'onSecondary',
  ghost: 'muted',
  warning: 'onWarning',
  danger: 'onDanger',
} as const

export const styles = StyleSheet.create((theme) => ({
  base: {
    minHeight: theme.controlHeight.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    borderRadius: theme.radius.full,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.sm,
    variants: {
      variant: {
        // The eyeshine gradient is applied inline by AppButton (RN processes
        // backgroundImage in JS); this solid color is its fallback.
        // Filled variants carry a solid rim plus a gradient face (applied
        // inline by AppButton, since RN processes backgroundImage in JS);
        // the solid backgroundColor is the gradient's fallback.
        primary: {
          backgroundColor: theme.colors.accent,
          borderWidth: 1.5,
          borderColor: theme.colors.accentRim,
          boxShadow: theme.depth.raised,
        },
        secondary: {
          backgroundColor: theme.colors.secondary,
          borderWidth: 1.5,
          borderColor: theme.colors.secondaryRim,
          boxShadow: theme.depth.raisedNeutral,
        },
        ghost: { backgroundColor: 'transparent' },
        warning: {
          backgroundColor: theme.colors.warning,
          borderWidth: 1.5,
          borderColor: theme.colors.warningRim,
          boxShadow: theme.depth.raisedNeutral,
        },
        danger: {
          backgroundColor: theme.colors.dangerStrong,
          borderWidth: 1.5,
          borderColor: theme.colors.dangerRim,
          boxShadow: theme.depth.raisedNeutral,
        },
      },
      size: {
        default: {},
        // Actual size comes from AppButton's `diameter` prop (screen-dependent,
        // computed by the caller) — borderRadius here is a pre-diameter
        // fallback, overridden once `diameter` is set.
        circle: {
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.sm,
          borderRadius: theme.radius.full,
          paddingHorizontal: theme.spacing.lg,
        },
        compact: { paddingHorizontal: theme.spacing.md },
      },
    },
  },
  label: {
    ...theme.textVariants.labelSmall,
    textAlign: 'center',
    flexShrink: 1,
    variants: {
      variant: {
        primary: { color: theme.colors[LABEL_COLOR_KEY.primary] },
        secondary: { color: theme.colors[LABEL_COLOR_KEY.secondary] },
        ghost: { color: theme.colors[LABEL_COLOR_KEY.ghost] },
        warning: { color: theme.colors[LABEL_COLOR_KEY.warning] },
        danger: { color: theme.colors[LABEL_COLOR_KEY.danger] },
      },
      size: {
        default: {},
      },
    },
  },
  flex1: { flex: 1 },
  // Shared with every disabled action (themes.ts `opacity`).
  disabled: { opacity: theme.opacity.disabled },
  // The face sinks: bevel swaps for an inset shadow and the button drops a
  // pixel, so a press reads as a physical click, not a fade.
  pressed: {
    boxShadow: theme.depth.pressed,
    transform: [{ translateY: 1 }, { scale: theme.interaction.pressScale }],
  },
}))
