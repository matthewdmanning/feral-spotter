import { render } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { UnistylesRuntime } from 'react-native-unistyles'
import { PlatformMap } from '@/src/shared/ui/organisms/PlatformMap'

const mockAppleView = jest.fn((_props: object) => null)
const mockGoogleView = jest.fn((_props: object) => null)

jest.mock('expo-maps', () => ({
  AppleMaps: {
    View: (props: object) => mockAppleView(props),
    MapColorScheme: { LIGHT: 'LIGHT', DARK: 'DARK' },
  },
  GoogleMaps: {
    View: (props: object) => mockGoogleView(props),
    MapColorScheme: { LIGHT: 'LIGHT', DARK: 'DARK' },
  },
}))

const camera = { coordinates: { latitude: 0, longitude: 0 }, zoom: 10 }

// The mock runtime has no theme name; the map reads the one set here.
const runtime = UnistylesRuntime as unknown as { themeName?: string }
afterEach(() => {
  delete runtime.themeName
})

// A map left on the light scheme draws a bright block inside a dark screen.
it.each([
  ['ios', mockAppleView],
  ['android', mockGoogleView],
] as const)('the %s map follows the app theme', async (os, view) => {
  jest.replaceProperty(Platform, 'OS', os)
  for (const themeName of ['dark', 'light'] as const) {
    runtime.themeName = themeName
    await render(<PlatformMap cameraPosition={camera} />)
    expect(view).toHaveBeenLastCalledWith(
      expect.objectContaining({
        colorScheme: themeName === 'dark' ? 'DARK' : 'LIGHT',
      }),
    )
  }
})
