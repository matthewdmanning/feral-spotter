import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { useDateTimePicker } from '@/src/features/draft-submission/hooks/useDateTimePicker'

// Android calls onChange on Cancel too, with the value the dialog opened on:
// cancelling used to save the current time as a time the user chose.

const event = (type: 'set' | 'dismissed') => ({
  type,
  nativeEvent: { timestamp: 0, utcOffset: 0 },
})

it.each(['date', 'time'] as const)(
  'saves nothing when Android cancels at the %s step',
  async (step) => {
    jest.replaceProperty(Platform, 'OS', 'android')
    const onChange = jest.fn()
    const { result } = await renderHook(() =>
      useDateTimePicker(undefined, 'datetime', onChange),
    )

    await act(() => result.current.open())
    if (step === 'time')
      await act(() => result.current.handleChange(event('set'), new Date()))
    await act(() => result.current.handleChange(event('dismissed'), new Date()))

    expect(onChange).not.toHaveBeenCalled()
    expect(result.current.show).toBe(false)
  },
)
