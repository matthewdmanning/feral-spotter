/**
 * The camera's mode strip: one row of mode labels just above the shutter.
 *
 * Renders only. Which modes are offered, which is selected, whether picks are
 * allowed and what a pick does all come in as props from useCameraModes.
 */

import type { CameraMode } from '@/src/features/camera-control/lib/cameraModes'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { cameraCopy, formatCopy } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Pressable,
  ScrollView,
  View,
  type LayoutChangeEvent,
  type LayoutRectangle,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native'
import { styles } from './index.styles'

interface CameraModeStripProps {
  modes: readonly CameraMode[]
  selected: CameraMode
  onSelect: (mode: CameraMode) => void
  /** True while a pick would do nothing (a capture runs, or the camera is binding). */
  disabled?: boolean
}

const modeLabel = (mode: CameraMode) =>
  cameraCopy.fieldModes[mode ?? 'standard']

// Photo capture mode selection is for research use only. This will be automatically selected after photo mode has been optimized.
export function CameraModeStrip({
  modes,
  selected,
  onSelect,
  disabled = false,
}: CameraModeStripProps) {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const chipLayouts = useRef(new Map<string, LayoutRectangle>())
  const stripWidth = useRef(0)
  const contentWidth = useRef(0)
  const scrollX = useRef(0)
  // Set once the selected chip has been put in view for the first time, which
  // happens without animation. Later centring follows a change of selection.
  const hasCentred = useRef(false)
  // Which edges have more chips beyond them, for the edge cues.
  const [edges, setEdges] = useState({ start: false, end: false })

  const updateEdges = useCallback(() => {
    const start = scrollX.current > 1
    const end = scrollX.current + stripWidth.current < contentWidth.current - 1
    setEdges((current) =>
      current.start === start && current.end === end ? current : { start, end },
    )
  }, [])

  // With enlarged text the row is wider than the screen, so keep the selected
  // chip in the middle of it.
  const centreSelected = useCallback(
    (animated: boolean) => {
      const chip = chipLayouts.current.get(String(selected))
      if (!chip || stripWidth.current <= 0) return
      hasCentred.current = true
      scrollRef.current?.scrollTo({
        x: Math.max(0, chip.x + chip.width / 2 - stripWidth.current / 2),
        animated,
      })
    },
    [selected],
  )

  // Only a change of selection moves the row, so a list update (Night arriving)
  // or a manual scroll is not undone.
  useEffect(() => centreSelected(true), [centreSelected])

  const centreFirstTime = useCallback(() => {
    if (!hasCentred.current) centreSelected(false)
  }, [centreSelected])

  const onStripLayout = useCallback(
    (event: LayoutChangeEvent) => {
      stripWidth.current = event.nativeEvent.layout.width
      centreFirstTime()
      updateEdges()
    },
    [centreFirstTime, updateEdges],
  )

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollX.current = event.nativeEvent.contentOffset.x
      updateEdges()
    },
    [updateEdges],
  )

  const onContentSizeChange = useCallback(
    (width: number) => {
      contentWidth.current = width
      updateEdges()
    },
    [updateEdges],
  )

  return (
    <View style={styles.modeStrip}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.modeStripContent}
        onLayout={onStripLayout}
        onScroll={onScroll}
        onContentSizeChange={onContentSizeChange}
        scrollEventThrottle={32}
        // Same rule as the legacy camera while it captures: touches pass
        // through, and the dimmed chips say why.
        pointerEvents={disabled ? 'none' : 'auto'}
        accessibilityRole="radiogroup"
        accessibilityLabel={cameraCopy.modeStrip}
      >
        {modes.map((mode) => {
          const isSelected = mode === selected
          const label = modeLabel(mode)
          return (
            <Pressable
              key={String(mode)}
              disabled={disabled}
              onPressIn={selectionHaptic}
              onPress={() => onSelect(mode)}
              onLayout={(event) => {
                chipLayouts.current.set(String(mode), event.nativeEvent.layout)
                if (isSelected) centreFirstTime()
              }}
              style={({ pressed }) => [
                styles.modeChip,
                isSelected && styles.modeChipSelected,
                pressed && styles.modeChipPressed,
                disabled && styles.modeChipDisabled,
              ]}
              accessibilityRole="radio"
              accessibilityLabel={formatCopy(cameraCopy.modeOption, {
                mode: label,
              })}
              accessibilityState={{
                selected: isSelected,
                checked: isSelected,
                disabled,
              }}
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
      {edges.start && (
        <View
          pointerEvents="none"
          style={[styles.modeEdgeCue, styles.modeEdgeCueStart]}
        />
      )}
      {edges.end && (
        <View
          pointerEvents="none"
          style={[styles.modeEdgeCue, styles.modeEdgeCueEnd]}
        />
      )}
    </View>
  )
}
