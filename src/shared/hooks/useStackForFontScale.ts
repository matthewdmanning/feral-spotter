/**
 * shared/hooks/useStackForFontScale.ts
 * Whether the OS font size is large enough that side-by-side content should
 * stack (WCAG 1.4.10 reflow). One rule for ButtonRow and the History cards.
 */

import { useWindowDimensions } from 'react-native'
import { BUTTON_ROW_STACK_FONT_SCALE } from '@/src/shared/config/constants'

export function useStackForFontScale(): boolean {
  // useWindowDimensions updates when the OS font size changes.
  const { fontScale } = useWindowDimensions()
  return fontScale >= BUTTON_ROW_STACK_FONT_SCALE
}
