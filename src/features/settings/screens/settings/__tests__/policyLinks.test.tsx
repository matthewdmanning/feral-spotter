import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { Linking } from 'react-native'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { itSlow } from '@/src/test-utils/slowTests'

// Published policies are read once, when the page module loads.
jest.mock('@/src/shared/config/constants', () => {
  const actual = jest.requireActual('@/src/shared/config/constants')
  return {
    ...actual,
    FEATURE_FLAGS: { ...actual.FEATURE_FLAGS, publishedPolicies: true },
    PRIVACY_POLICY_URL: 'https://feralspotter.example/privacy',
    DATA_POLICY_URL: 'https://feralspotter.example/data',
  }
})

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)

it.each([
  ['Privacy Policy', 'https://feralspotter.example/privacy'],
  ['Data Policy', 'https://feralspotter.example/data'],
])('once published, %s opens its own page', async (label, url) => {
  const open = jest.spyOn(Linking, 'openURL')
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })

  await userEvent.press(screen.getByRole('link', { name: label }))

  expect(open).toHaveBeenCalledTimes(1)
  expect(open).toHaveBeenCalledWith(url)
})

itSlow('a device that cannot open the page says so', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No handler'))
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })

  await userEvent.press(screen.getByRole('link', { name: 'Privacy Policy' }))

  await waitFor(() =>
    expect(useUIStore.getState().dialog?.title).toBe(
      'Could not open the policy',
    ),
  )
})
