import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'
import SharedSightingsScreen from '@/src/features/organizations/sharing/screens/SharedSightingsScreen'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { fakeOrganizationsService } from '@/src/test-utils/organizationsService'
import { queryWrapper } from '@/src/test-utils/queryClient'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: opening a shared Sighting and loading its photos
 * A member selects a Sighting, reads human-friendly cat details, and loads
 * photos sequentially so the single-instance endpoint is not overwhelmed.
 *
 * States:
 * - Sighting list: shared Sighting summary is available.
 * - Details: cat attributes use readable labels and values.
 * - Photo loading: next photo waits for the current request to finish.
 * - Photo failed: the error and "Retry photo"; the next photo has started.
 * Events: select a Sighting, request each photo, resolve a photo response,
 * a photo request fails, Retry photo fails again.
 *
 * Flow: retrying a failed photo
 * A photo fails and the member retries it, and it fails again. Only the one
 * next photo may have started: a retry that counted as another settle
 * would start a third photo early.
 */
itSlow(
  'a selected sighting shows readable cat details and loads its photos one at a time',
  async () => {
    const user = userEvent.setup()
    useAuthStore.setState({
      user: { uid: 'member', email: null },
      isReady: true,
    })
    useUIStore.setState({ isOnline: true })
    useOrganizationsFlag.setState({ enabled: true })
    let releasePhoto: () => void = () => {}
    const service = await fakeOrganizationsService((body) => {
      if (body.action === 'sharedPhoto')
        return new Promise((resolve) => {
          releasePhoto = () =>
            resolve({ status: 200, body: { image: 'data:image/jpeg;base64,' } })
        })
      return {
        status: 200,
        body: {
          sightings: [
            {
              id: 'pin',
              catCount: 1,
              generalLocation: { south: 1, north: 1.01, west: 2, east: 2.01 },
              cats: [{ ear_tipped: 'yes', age: 'adult' }],
              photoCount: 2,
            },
          ],
          cursor: null,
        },
      }
    })
    await renderRouter(
      { 'organizations/[id]/sightings': SharedSightingsScreen },
      {
        initialUrl: '/organizations/org/sightings',
        wrapper: queryWrapper().wrapper,
      },
    )
    await user.press(
      await screen.findByRole('button', {
        name: 'Sighting 1: 1 cat · Approximate area',
      }),
    )
    expect(screen.getByText('Ear Tipped')).toBeOnTheScreen()
    expect(screen.getByText('Yes')).toBeOnTheScreen()
    expect(screen.getByText('Adult')).toBeOnTheScreen()
    expect(screen.queryByText(/ear_tipped/)).toBeNull()
    const photoRequests = () =>
      service.requests.filter((body) => body.action === 'sharedPhoto')
    expect(photoRequests()).toHaveLength(1)
    await act(async () => releasePhoto())
    // TanStack Query batches its notifications, so the next request follows a tick later.
    await waitFor(() =>
      expect(photoRequests().map((body) => body.index)).toEqual([0, 1]),
    )
  },
)

test('retrying a failed photo does not start a later photo early', async () => {
  const user = userEvent.setup()
  useAuthStore.setState({ user: { uid: 'member', email: null }, isReady: true })
  useUIStore.setState({ isOnline: true })
  useOrganizationsFlag.setState({ enabled: true })
  const service = await fakeOrganizationsService((body) => {
    if (body.action === 'sharedPhoto')
      // The first photo always fails; later photos never answer.
      return body.index === 0 ? { status: 500 } : new Promise(() => {})
    return {
      status: 200,
      body: {
        sightings: [
          {
            id: 'pin',
            catCount: 1,
            generalLocation: { south: 1, north: 1.01, west: 2, east: 2.01 },
            cats: [],
            photoCount: 3,
          },
        ],
        cursor: null,
      },
    }
  })
  await renderRouter(
    { 'organizations/[id]/sightings': SharedSightingsScreen },
    {
      initialUrl: '/organizations/org/sightings',
      wrapper: queryWrapper().wrapper,
    },
  )
  await user.press(
    await screen.findByRole('button', {
      name: 'Sighting 1: 1 cat · Approximate area',
    }),
  )
  const photoIndexes = () =>
    service.requests
      .filter((body) => body.action === 'sharedPhoto')
      .map((body) => body.index)

  await user.press(await screen.findByText('Retry photo'))
  await screen.findByText('Retry photo')
  await waitFor(() => expect(photoIndexes()).toEqual([0, 1, 0]))
  expect(photoIndexes()).not.toContain(2)
})
