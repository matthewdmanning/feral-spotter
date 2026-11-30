import { render, screen, userEvent } from '@testing-library/react-native'
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native'
import { useState } from 'react'
import { SegmentedControl } from '@/src/shared/ui/atoms/SegmentedControl'

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}))

function Harness() {
  const [value, setValue] = useState<string | undefined>()
  return (
    <SegmentedControl
      label="Coat"
      value={value}
      onChange={setValue}
      options={[
        { value: 'bicolor', label: 'Bicolor & Piebald' },
        { value: 'solid', label: 'Solid' },
      ]}
    />
  )
}

function SingleRowHarness({ value = 'balanced' }: { value?: string }) {
  return (
    <SegmentedControl
      label="Capture Priority"
      value={value}
      onChange={() => {}}
      options={[
        { value: 'speed', label: 'Speed' },
        { value: 'balanced', label: 'Balanced' },
        { value: 'quality', label: 'Quality' },
      ]}
      singleRow
    />
  )
}

// Renderer evidence only; this does not measure native scrolling or reachability.
// One value is enough: fontScale only feeds flexBasis here. 2 is the app cap
// (MAX_FONT_SIZE_MULTIPLIER).
it.each([2])(
  'retains complete choices and selection at font scale %s',
  async (fontScale) => {
    jest
      .mocked(useWindowDimensions)
      .mockReturnValue({ width: 320, height: 640, scale: 1, fontScale })
    await render(<Harness />)
    const label = screen.getByText('Bicolor & Piebald')
    expect(label.props.numberOfLines).toBeUndefined()
    const button = screen.getByRole('button', { name: 'Bicolor & Piebald' })
    expect(
      StyleSheet.flatten(button.props.style).minHeight,
    ).toBeGreaterThanOrEqual(48)
    await userEvent.press(button)
    expect(button).toBeSelected()
    await userEvent.press(button)
    expect(button).not.toBeSelected()
  },
)

it('renders every single-row choice in a horizontal track at the 2x font ceiling', async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 2 })
  await render(<SingleRowHarness />)
  const scrollView = screen.getByTestId('Capture Priority')
  expect(scrollView.props.horizontal).toBe(true)
  expect(
    StyleSheet.flatten(screen.getByLabelText('Capture Priority').props.style)
      .flexWrap,
  ).toBe('nowrap')

  const widths: number[] = []
  for (const label of ['Speed', 'Balanced', 'Quality']) {
    const button = screen.getByRole('button', { name: label })
    expect(button).toBeOnTheScreen()
    expect(
      StyleSheet.flatten(button.props.style).minHeight,
    ).toBeGreaterThanOrEqual(48)
    const minWidth = StyleSheet.flatten(button.props.style).minWidth
    expect(minWidth).toBeGreaterThanOrEqual(224)
    widths.push(minWidth)
    expect(StyleSheet.flatten(screen.getByText(label).props.style)).toEqual(
      expect.objectContaining({ width: '100%' }),
    )
  }
  expect(new Set(widths).size).toBe(1)
})

it('reveals the saved choice when the one-row track overflows', async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 2 })
  const scrollTo = jest
    .spyOn(ScrollView.prototype, 'scrollTo')
    .mockImplementation()
  await render(<SingleRowHarness value="quality" />)

  screen.getByTestId('Capture Priority').props.onContentSizeChange(672, 48)
  expect(scrollTo).toHaveBeenCalledWith({ x: 448, animated: false })
})
