import { act, screen, waitFor } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import { router } from 'expo-router'
import { Text } from 'react-native'
import { discardUnsurvivingDraft } from '@/src/features/draft-submission/lib/draft'
import {
  initializeDraft,
  useDraftStartupStore,
} from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import * as SplashScreen from 'expo-splash-screen'
import RootLayout from '@/src/app/_layout'
import SubmissionLayout from '@/src/app/submission/_layout'
import { itSlow } from '@/src/test-utils/slowTests'

jest.mock('@/src/shared/config/unistyles', () => ({}))
jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'),
)
jest.mock('@/src/features/draft-submission/lib/draft', () => ({
  discardUnsurvivingDraft: jest.fn(),
}))
jest.mock('@/src/providers/AppProviders', () => ({
  AppProviders: ({ children }: { children: React.ReactNode }) => children,
}))
jest.mock('@expo-google-fonts/nunito/useFonts', () => ({
  useFonts: () => [true, null],
}))
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(undefined),
  hideAsync: jest.fn().mockResolvedValue(undefined),
}))

const routes = {
  _layout: RootLayout,
  '(home-tabs)/_layout': () => <Text>Home tabs</Text>,
  '(home-tabs)/index': () => <Text>Home route</Text>,
  '(home-tabs)/feral-reports': () => <Text>Reports route</Text>,
  '(home-tabs)/settings': () => <Text>Settings route</Text>,
  'sighting/[id]': () => <Text>Sighting route</Text>,
  'settings/account': () => <Text>Account route</Text>,
  'settings/privacy': () => <Text>Privacy route</Text>,
  'settings/preferences': () => <Text>Preferences route</Text>,
  'intro-flow': () => <Text>Intro route</Text>,
  'sign-in': () => <Text>Sign-in route</Text>,
  register: () => <Text>Registration route</Text>,
  'account-name': () => <Text>Account name route</Text>,
  'email-opt-in': () => <Text>Email opt-in route</Text>,
  'analytics-consent': () => <Text>Analytics consent route</Text>,
  consent: () => <Text>Consent route</Text>,
  'data-agreement': () => <Text>Agreement route</Text>,
  camera: () => <Text>Camera route</Text>,
  '(home-tabs)/organizations/index': () => <Text>Organizations route</Text>,
  '(home-tabs)/organizations/[id]/index': () => <Text>Organization route</Text>,
  '(home-tabs)/organizations/[id]/members': () => <Text>Members route</Text>,
  '(home-tabs)/organizations/[id]/sightings': () => (
    <Text>Shared Sightings route</Text>
  ),
  'submission/_layout': SubmissionLayout,
  'submission/create': () => <Text>Submission routes mounted</Text>,
  'submission/cats': () => <Text>Cat Form route</Text>,
  'submission/annotate': () => <Text>Annotate route</Text>,
  'submission/location-picker': () => <Text>Location picker route</Text>,
}

describe('RootLayout draft start-up ordering', () => {
  beforeEach(() => {
    useDraftStartupStore.setState(useDraftStartupStore.getInitialState(), true)
    jest
      .mocked(discardUnsurvivingDraft)
      .mockReset()
      .mockResolvedValue(undefined)
  })

  itSlow(
    'holds submission routes during cleanup while leaving the camera route available',
    async () => {
      useDraftStartupStore.setState({
        phase: 'cleaning',
        task: new Promise<void>(() => {}),
      })
      await renderRouter(routes, { initialUrl: '/submission/create' })
      expect(screen.getByText('Preparing Your Sighting')).toBeOnTheScreen()
      await act(async () => router.push('/camera'))
      expect(await screen.findByText('Camera route')).toBeOnTheScreen()
      await act(async () => router.back())
      expect(screen.getByText('Preparing Your Sighting')).toBeOnTheScreen()
      await act(() => useDraftStartupStore.setState({ phase: 'ready' }))
      expect(
        await screen.findByText('Submission routes mounted'),
      ).toBeOnTheScreen()
    },
  )

  it('mounts routes and releases the splash while restoration and cleanup are pending', async () => {
    let finishCleanup!: () => void
    let enableCapture!: () => void
    jest
      .mocked(discardUnsurvivingDraft)
      .mockImplementationOnce((_now, onCaptureReady) => {
        enableCapture = () => onCaptureReady?.()
        return new Promise<void>((resolve) => {
          finishCleanup = resolve
        })
      })

    await renderRouter(routes, { initialUrl: '/camera' })
    expect(screen.getByText('Camera route')).toBeOnTheScreen()
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(discardUnsurvivingDraft).toHaveBeenCalledTimes(1),
    )
    expect(useDraftStartupStore.getState().phase).toBe('restoring')

    const sharedTask = initializeDraft()
    expect(initializeDraft()).toBe(sharedTask)
    await act(() => enableCapture())
    expect(useDraftStartupStore.getState().phase).toBe('cleaning')

    await act(async () => finishCleanup())
    await sharedTask
    expect(useDraftStartupStore.getState().phase).toBe('ready')
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1)
  })

  it('reports a cleanup failure and still releases the splash', async () => {
    const error = new Error('Storage unavailable')
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.mocked(discardUnsurvivingDraft).mockRejectedValueOnce(error)
    try {
      await renderRouter(routes, { initialUrl: '/camera' })
      await waitFor(() =>
        expect(screen.getByText('Camera route')).toBeOnTheScreen(),
      )
      expect(log).toHaveBeenCalledWith(
        'Could not restore the draft at start-up',
        error,
      )
      expect(useDraftStartupStore.getState().phase).toBe('error')
      expect(screen.getByText('Camera route')).toBeOnTheScreen()
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1)
    } finally {
      log.mockRestore()
    }
  })
})
