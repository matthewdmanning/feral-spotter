import { render, screen, userEvent } from '@testing-library/react-native'
import { UnistylesRuntime } from 'react-native-unistyles'
import { CameraModeStrip } from '@/src/features/camera-control/screens/camera/CameraModeStrip'

describe('CameraModeStrip', () => {
  it('shows only the modes it is given, marks the selected one, and selects on tap', async () => {
    const onSelect = jest.fn()
    await render(
      <CameraModeStrip
        modes={[null, 'low_light', 'distant_motion']}
        selected="low_light"
        onSelect={onSelect}
      />,
    )

    expect(screen.queryByRole('radio', { name: 'Night mode' })).toBeNull()
    expect(
      screen.getByRole('radio', { name: 'Low light mode', checked: true }),
    ).toBeTruthy()
    expect(
      screen.getByRole('radio', { name: 'Standard mode', checked: false }),
    ).toBeTruthy()

    await userEvent.press(screen.getByRole('radio', { name: 'Motion mode' }))
    expect(onSelect).toHaveBeenCalledWith('distant_motion')
  })

  it('does not select while disabled, and says so to a screen reader', async () => {
    const onSelect = jest.fn()
    await render(
      <CameraModeStrip
        modes={[null, 'low_light']}
        selected={null}
        onSelect={onSelect}
        disabled
      />,
    )

    const chip = screen.getByRole('radio', { name: 'Low light mode' })
    expect(chip).toBeDisabled()
    await userEvent.press(chip)
    expect(onSelect).not.toHaveBeenCalled()
  })

  // The unistyles mock does not switch themes (setTheme leaves the first one
  // active), so this checks the theme the runtime reports, with real tokens.
  it('fills the selected chip with the accent colour and keeps the touch-target height', async () => {
    const theme = UnistylesRuntime.getTheme()
    await render(
      <CameraModeStrip
        modes={[null, 'low_light']}
        selected="low_light"
        onSelect={jest.fn()}
      />,
    )

    const selected = screen.getByRole('radio', { name: 'Low light mode' })
    const idle = screen.getByRole('radio', { name: 'Standard mode' })
    expect(selected).toHaveStyle({
      backgroundColor: theme.colors.accent,
      minHeight: theme.controlHeight.touchTarget,
    })
    expect(idle).toHaveStyle({ backgroundColor: theme.colors.surface })
    expect(screen.getByText('Low light')).toHaveStyle({
      color: theme.colors.accentText,
    })
  })
})
