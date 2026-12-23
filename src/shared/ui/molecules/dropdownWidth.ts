import type { AppTheme } from '@/src/shared/config/unistyles'

/**
 * The width a Dropdown needs to show its longest text on one line. Estimated
 * from the character count: React Native cannot measure text before it draws
 * it. A short estimate only wraps the text; it is never cut off.
 */
export function dropdownWidth(
  texts: readonly string[],
  fontScale: number,
  theme: Pick<AppTheme, 'dropdown' | 'textVariants' | 'spacing' | 'iconSize'>,
): number {
  const longest = Math.max(...texts.map((t) => t.length))
  const text =
    longest *
    theme.textVariants.body.fontSize *
    theme.dropdown.charWidthRatio *
    fontScale
  // Side padding, the caret and its gap.
  const chrome = 2 * theme.spacing.md + theme.spacing.sm + theme.iconSize.sm
  return Math.ceil(text + chrome)
}
