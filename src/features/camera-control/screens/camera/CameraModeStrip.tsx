/**
 * The camera's mode strip: one row of mode labels just above the shutter.
 *
 * Renders only. Which modes are offered, which is selected and what a pick
 * does all come in as props from useCameraModes.
 */

import type { CameraMode } from '@/src/features/camera-control/lib/cameraModes'
import { cameraCopy, formatCopy } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import { useCallback, useEffect, useRef } from 'react'
import {
  Pressable,
  ScrollView,
  type LayoutChangeEvent,
  type LayoutRectangle,
  type ScrollViewInstance,
} from 'react-native'
import { styles } from './index.styles'

interface CameraModeStripProps {
  modes: readonly CameraMode[]
  selected: CameraMode
  onSelect: (mode: CameraMode) => void
}

const modeLabel = (mode: CameraMode) =>
  cameraCopy.fieldModes[mode ?? 'standard']

export function CameraModeStrip({
  modes,
  selected,
  onSelect,
}: CameraModeStripProps) {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const chipLayouts = useRef(new Map<string, LayoutRectangle>())
  const stripWidth = useRef(0)

  // With enlarged text the row is wider than the screen, so keep the selected
  // chip in the middle of it.
  const centreSelected = useCallback(() => {
    const chip = chipLayouts.current.get(String(selected))
    if (!chip || stripWidth.current <= 0) return
    scrollRef.current?.scrollTo({
      x: Math.max(0, chip.x + chip.width / 2 - stripWidth.current / 2),
      animated: true,
    })
  }, [selected])

  useEffect(centreSelected, [centreSelected, modes])

  const onStripLayout = useCallback(
    (event: LayoutChangeEvent) => {
      stripWidth.current = event.nativeEvent.layout.width
      centreSelected()
    },
    [centreSelected],
  )

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.modeStrip}
      contentContainerStyle={styles.modeStripContent}
      onLayout={onStripLayout}
      accessibilityRole="radiogroup"
      accessibilityLabel={cameraCopy.modeStrip}
    >
      {modes.map((mode) => {
        const isSelected = mode === selected
        const label = modeLabel(mode)
        return (
          <Pressable
            key={String(mode)}
            onPress={() => onSelect(mode)}
            onLayout={(event) => {
              chipLayouts.current.set(String(mode), event.nativeEvent.layout)
              if (isSelected) centreSelected()
            }}
            style={[styles.modeChip, isSelected && styles.modeChipSelected]}
            accessibilityRole="radio"
            accessibilityLabel={formatCopy(cameraCopy.modeOption, {
              mode: label,
            })}
            accessibilityState={{ selected: isSelected, checked: isSelected }}
          >
            <Text
              style={[
                styles.modeChipText,
                isSelected && styles.modeChipTextSelected,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
