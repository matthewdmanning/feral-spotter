import { darkTheme } from '@/src/shared/config/themes'
import { dropdownWidth } from '@/src/shared/ui/molecules/dropdownWidth'

// The failure: the width stops following the font scale or the longest
// option, and rows keep two cramped fields at large text (#609). Numbers
// only; no device layout is measured here.
it('fits two short fields on a phone card, and one at large text', () => {
  // 360dp phone less the screen gutter and card padding on both sides.
  const row =
    360 - 2 * darkTheme.layout.gutter - 2 * darkTheme.layout.cardPadding
  const pairFits = (longest: string, fontScale: number) =>
    2 * dropdownWidth([longest], fontScale, darkTheme) + darkTheme.spacing.md <=
    row

  expect(pairFits('Uncertain', 1)).toBe(true)
  expect(pairFits('Uncertain', 2)).toBe(false)
  expect(pairFits('Tabby with Orange Patches', 1)).toBe(false)
})
