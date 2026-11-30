import { render, screen, userEvent } from '@testing-library/react-native'
import { router } from 'expo-router'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import SettingsScreen from '@/src/features/settings/screens/settings'

/**
 * Flow: Settings tab opens each Settings page
 * A signed-in user on the Settings tab taps Account, Privacy and Data, or
 * Preferences. Each row must push a route that exists. A typo in a path, or a
 * route file moved without its row, leaves a dead row that opens nothing.
 *
 * States:
 * - Settings tab: three page rows; the version card.
 * - Page pushed: the row's route is on the stack.
 * Events: tap a page row.
 */

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}))

const APP_DIR = join(__dirname, '../../../../../app')

it.each(['Account', 'Privacy and Data', 'Preferences'])(
  'the %s row pushes a route that has a screen',
  async (label) => {
    await render(<SettingsScreen />)
    await userEvent.press(screen.getByRole('link', { name: label }))
    expect(router.push).toHaveBeenCalledTimes(1)
    const href = jest.mocked(router.push).mock.calls[0][0] as string
    expect(existsSync(join(APP_DIR, `${href}.tsx`))).toBe(true)
  },
)
