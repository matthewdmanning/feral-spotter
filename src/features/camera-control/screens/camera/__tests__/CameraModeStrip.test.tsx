import { render, screen, userEvent } from '@testing-library/react-native'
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
})
