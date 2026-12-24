/**
 * shared/ui/molecules/Dropdown.tsx
 * A labelled field that opens its options in the app dialog (#609).
 *
 * The trigger lays out every option out of sight, so the field is as wide as
 * its longest text and a wrapping flex row fits as many as the screen holds.
 */

import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown'
import { CheckIcon } from 'phosphor-react-native/src/icons/Check'
import { commonCopy } from '@/src/shared/config/text'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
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
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  const close = () => setOpen(false)
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: selected?.label ?? commonCopy.select }}
        style={styles.trigger}
      >
        <View style={styles.valueColumn}>
          <Text style={selected ? styles.value : styles.placeholder}>
            {selected?.label ?? commonCopy.select}
          </Text>
          <View style={styles.sizer} aria-hidden>
            {[commonCopy.select, ...options.map((o) => o.label)].map((text) => (
              <Text key={text} style={styles.value}>
                {text}
              </Text>
            ))}
          </View>
        </View>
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
