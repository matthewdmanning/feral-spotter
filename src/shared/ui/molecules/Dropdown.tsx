/**
 * shared/ui/molecules/Dropdown.tsx
 * A labelled field that opens its options in the app dialog (#609).
 *
 * The field asks for the width its longest text needs at the current font
 * scale, so a wrapping flex row fits as many fields as the screen holds.
 */

import { useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown'
import { CheckIcon } from 'phosphor-react-native/src/icons/Check'
import { commonCopy, MAX_FONT_SIZE_MULTIPLIER } from '@/src/shared/config/text'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { dropdownWidth } from '@/src/shared/ui/molecules/dropdownWidth'
import { styles } from './Dropdown.styles'

interface Option<T extends string> {
  value: T
  label: string
}

interface DropdownProps<T extends string> {
  label: string
  options: readonly Option<T>[]
  value: T | undefined
  /** Choosing the selected option again clears it (`undefined`). */
  onChange: (value: T | undefined) => void
  accessibilityLabel?: string
}

export function Dropdown<T extends string>({
  label,
  options,
  value,
  onChange,
  accessibilityLabel = label,
}: DropdownProps<T>) {
  const { theme } = useUnistyles()
  const { fontScale } = useWindowDimensions()
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  const close = () => setOpen(false)
  const width = dropdownWidth(
    [label, commonCopy.select, ...options.map((o) => o.label)],
    Math.min(fontScale, MAX_FONT_SIZE_MULTIPLIER),
    theme,
  )

  return (
    <View style={[styles.field, { flexBasis: width }]}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: selected?.label ?? commonCopy.select }}
        style={styles.trigger}
      >
        <Text style={selected ? styles.value : styles.placeholder}>
          {selected?.label ?? commonCopy.select}
        </Text>
        <CaretDownIcon size={theme.iconSize.sm} color={theme.colors.muted} />
      </Pressable>
      {open && (
        <DialogShell title={label} onRequestClose={close}>
          <View accessibilityRole="radiogroup">
            {options.map((option) => {
              const checked = option.value === value
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    selectionHaptic()
                    onChange(checked ? undefined : option.value)
                    close()
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  accessibilityLabel={option.label}
                  style={[styles.option, checked && styles.optionSelected]}
                >
                  <Text
                    style={checked ? styles.optionTextOn : styles.optionText}
                  >
                    {option.label}
                  </Text>
                  {checked && (
                    <CheckIcon
                      size={theme.iconSize.sm}
                      color={theme.colors.selectionText}
                    />
                  )}
                </Pressable>
              )
            })}
          </View>
          <TextButton onPress={close}>{commonCopy.cancel}</TextButton>
        </DialogShell>
      )}
    </View>
  )
}
