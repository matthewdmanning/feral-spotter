import { useRef, useState } from 'react'
import { useUnistyles } from 'react-native-unistyles'
import { MAX_FONT_SIZE_MULTIPLIER } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import {
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native'
import { styles } from './SegmentedControl.styles'
import { selectionHaptic } from '@/src/shared/lib/haptics'

interface Option<T extends string | number> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string | number> {
  label: string
  options: Option<T>[]
  value: T | undefined
  onChange: (value: T | undefined) => void
  accessibilityLabel?: string
  /**
   * A choice is always held: tapping the selected option does nothing, so
   * `onChange` never receives undefined. Off by default, where tapping the
   * selected option clears it (a cat attribute left unset). A required
   * control is announced as a radio group, an optional one as buttons.
   */
  required?: boolean
  /** Keep every option on one row, sharing the width equally. */
  singleRow?: boolean
}

interface SegmentedRowProps<T extends string | number> {
  options: Option<T>[]
  value: T | undefined
  onChange: (value: T | undefined) => void
  accessibilityLabel: string
  /** See SegmentedControlProps.required. */
  required?: boolean
  /** See SegmentedControlProps.singleRow. */
  singleRow?: boolean
}

/** The track of options alone, for controls that stack more than one. */
export function SegmentedRow<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  required = false,
  singleRow = false,
}: SegmentedRowProps<T>) {
  const { theme } = useUnistyles()
  const { width, fontScale } = useWindowDimensions()
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const rowWidth =
    measuredWidth ??
    width - 2 * theme.layout.gutter - 2 * theme.layout.cardPadding
  const availableWidth =
    rowWidth - 2 * theme.spacing.xs - 2 * theme.borderWidth.control
  const optionWidth = Math.min(
    Math.max(0, availableWidth),
    theme.controlWidth.choice * Math.min(fontScale, MAX_FONT_SIZE_MULTIPLIER),
  )
  const row = (
    <View
      style={[styles.row, singleRow && styles.rowSingle]}
      accessibilityRole={required ? 'radiogroup' : undefined}
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => setMeasuredWidth(event.nativeEvent.layout.width)}
    >
      {options.map((opt) => {
        const selected = opt.value === value
        return (
          <Pressable
            key={String(opt.value)}
            onPressIn={selectionHaptic}
            onPress={() => {
              if (selected && required) return
              onChange(selected ? undefined : opt.value)
            }}
            style={({ pressed }) => [
              styles.option,
              singleRow && styles.optionSingle,
              {
                flexBasis: singleRow ? 0 : optionWidth,
                minWidth: singleRow && fontScale > 1 ? optionWidth : undefined,
              },
              selected ? styles.optionSelected : styles.optionIdle,
              pressed && styles.optionPressed,
            ]}
            accessibilityRole={required ? 'radio' : 'button'}
            accessibilityState={required ? { checked: selected } : { selected }}
            accessibilityLabel={opt.label}
          >
            <Text
              style={[
                selected ? styles.textSelected : styles.textIdle,
                singleRow && styles.textSingle,
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
  return singleRow ? (
    <ScrollView
      ref={scrollRef}
      horizontal
      testID={accessibilityLabel}
      style={styles.scrollSingle}
      contentContainerStyle={styles.scrollContentSingle}
      onContentSizeChange={() => {
        const selectedIndex = options.findIndex((opt) => opt.value === value)
        scrollRef.current?.scrollTo({
          x: Math.max(0, selectedIndex) * optionWidth,
          animated: false,
        })
      }}
    >
      {row}
    </ScrollView>
  ) : (
    row
  )
}

export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  accessibilityLabel,
  required,
  singleRow,
}: SegmentedControlProps<T>) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <SegmentedRow
        options={options}
        value={value}
        onChange={onChange}
        accessibilityLabel={accessibilityLabel ?? label}
        required={required}
        singleRow={singleRow}
      />
    </View>
  )
}
