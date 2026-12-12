import { StyleSheet } from 'react-native-unistyles'

export type ReticleCorner =
  'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'

export const styles = StyleSheet.create((theme, rt) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  // Fills the screen while the content fits; scrolls past it (NAV-8).
  scrollContent: { flexGrow: 1 },
  // No horizontal padding — the buffer around the circular entrypoint
  // buttons is computed from the screen edge (see HomeScreen's
  // entrypointBuffer), not a fixed inset.
  entrypointArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    // Floor for the space between the two circles. space-evenly alone
    // lets it shrink on short screens.
    gap: theme.spacing.md,
    paddingTop: rt.insets.top,
  },
  /** One corner mark of the viewfinder reticle, drawn with two borders. */
  reticleCorner: (
    corner: ReticleCorner,
    inset: number,
    size: number,
    color: string,
  ) => {
    const top = corner.startsWith('top')
    const left = corner.endsWith('Left')
    const thickness = theme.reticle.thickness
    // Rounded bends soften the reticle from a hard crop mark into a friendly
    // viewfinder.
    const bend = size * 0.4
    return {
      position: 'absolute' as const,
      width: size,
      height: size,
      borderColor: color,
      opacity: theme.reticle.opacity,
      [top ? 'top' : 'bottom']: inset,
      [left ? 'left' : 'right']: inset,
      [top ? 'borderTopWidth' : 'borderBottomWidth']: thickness,
      [left ? 'borderLeftWidth' : 'borderRightWidth']: thickness,
      [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: bend,
    }
  },
  bottomArea: {
    paddingHorizontal: theme.layout.gutter,
    paddingBottom: theme.spacing.lg,
  },
}))
