import '@shopify/flash-list/jestSetup'
import type { SightingSpot } from '@/src/features/history/lib/history'
import type { SubmissionCacheFile } from '@/src/shared/lib/submissionCache'
import { useFeralReports } from '@/src/features/history/hooks/useFeralReports'
import { SightingsMap } from '@/src/features/history/components/SightingsMap'
import { router } from 'expo-router'
import { act, render, screen, userEvent } from '@testing-library/react-native'
import FeralReportsScreen from '@/src/features/history/screens/feralReports/index'
import { historyCopy } from '@/src/shared/config/text'

// Stack.Screen needs a navigator; only the header options live there.
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: jest.fn(), navigate: jest.fn() },
}))
// Focus this check on list/card wiring; the history rules have their own suite.
jest.mock('@/src/features/history/hooks/useFeralReports')
// The component contract and Retry press are covered by SightingsMap tests.
jest.mock('@/src/features/history/components/SightingsMap', () => ({
  SightingsMap: jest.fn(() => null),
}))

const cache = (
  id: string,
  status: SubmissionCacheFile['status'],
  catCount: number,
) =>
  ({
    id,
    created_at: '2026-10-01T12:00:00.000Z',
    updated_at: '2026-10-01T12:00:00.000Z',
    status,
    metadata: {},
    cats: Array.from({ length: catCount }, (_, i) => ({ local_id: `c${i}` })),
  }) as unknown as SubmissionCacheFile

const showCaches = (
  caches: SubmissionCacheFile[],
  resumableId?: string,
  status: 'loading' | 'failed' | 'ready' = 'ready',
  onRefresh = jest.fn(),
  spots: SightingSpot[] = [],
) =>
  jest.mocked(useFeralReports).mockReturnValue({
    caches,
    spots,
    resumableId,
    status,
    refreshing: false,
    load: jest.fn(),
    onRefresh,
  })

// The failure this guards: the title row, legend and empty state now live in
// the list's own header and empty slots, so a list change can drop one of
// them (or the cards) without any other test noticing.
describe('Feral Reports screen', () => {
  // NAV-5: before the read lands, or when it fails, "No sightings yet" made
  // a user think their history was gone.
  it('shows no empty state while loading', async () => {
    showCaches([], undefined, 'loading')
    await render(<FeralReportsScreen />)

    expect(screen.getByLabelText(historyCopy.loading)).toBeOnTheScreen()
    expect(screen.queryByText('No sightings yet')).not.toBeOnTheScreen()
  })

  it('passes the history retry action to the map only when the read failed', async () => {
    const onRefresh = jest.fn()
    showCaches([], undefined, 'failed', onRefresh)
    const { rerender } = await render(<FeralReportsScreen />)

    const failedProps = jest.mocked(SightingsMap).mock.lastCall?.[0]
    expect(failedProps?.onRetry).toBe(onRefresh)

    showCaches([], undefined, 'ready', onRefresh)
    await rerender(<FeralReportsScreen />)
    expect(jest.mocked(SightingsMap).mock.lastCall?.[0].onRetry).toBeUndefined()
  })

  it('shows the empty state and no legend before any report exists', async () => {
    showCaches([])
    await render(<FeralReportsScreen />)

    expect(await screen.findByText('No sightings yet')).toBeOnTheScreen()
    expect(screen.getByText('0 total')).toBeOnTheScreen()
    expect(screen.queryByText('Failed')).not.toBeOnTheScreen()
  })

  it('lists each report with the legend and the total, and no empty state', async () => {
    showCaches([cache('a', 'Submitted', 2), cache('b', 'Failed', 0)])
    await render(<FeralReportsScreen />)

    expect(await screen.findByText('2 total')).toBeOnTheScreen()
    expect(screen.getByText('Cats: 2')).toBeOnTheScreen()
    expect(screen.getByText('None')).toBeOnTheScreen()
    // Legend labels plus each card's own status text.
    expect(screen.getAllByText('Submitted').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Failed').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('In Progress')).toBeOnTheScreen()
    expect(screen.queryByText('No sightings yet')).not.toBeOnTheScreen()
  })

  it('keeps map gestures, pin navigation and changing draft actions wired through the recycled list', async () => {
    const user = userEvent.setup()
    const caches = [
      cache('sent', 'Submitted', 2),
      cache('draft', 'In Progress', 1),
    ]
    const draftSpot: SightingSpot = {
      id: 'draft',
      latitude: 34,
      longitude: -82,
      catCount: 1,
      sightingIds: ['draft'],
    }
    // The chooser reads its spot from the hook's current pins.
    const sharedSpot: SightingSpot = {
      id: 'spot',
      latitude: 34,
      longitude: -82,
      catCount: 3,
      sightingIds: ['draft', 'sent'],
    }
    const spots = [draftSpot, sharedSpot]
    showCaches(caches, 'draft', 'ready', jest.fn(), spots)
    const { rerender } = await render(<FeralReportsScreen />)

    await user.press(
      screen.getByRole('button', { name: /Sighting, Submitted/ }),
    )
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/sighting/[id]',
      params: { id: 'sent' },
    })
    await user.press(
      screen.getByRole('button', { name: /Sighting, In Progress/ }),
    )
    expect(router.navigate).toHaveBeenLastCalledWith('/submission/create')

    const mapProps = () => jest.mocked(SightingsMap).mock.calls.at(-1)![0]
    await act(() => mapProps().onSpotPress(draftSpot))
    expect(router.navigate).toHaveBeenLastCalledWith('/submission/create')

    // The cache array stays identical: only the resume target changes.
    // A memoized card/list must still stop offering the abandoned draft.
    showCaches(caches, undefined, 'ready', jest.fn(), spots)
    await rerender(<FeralReportsScreen />)
    expect(
      screen.queryByRole('button', { name: /Sighting, In Progress/ }),
    ).toBeNull()
    expect(screen.getByText('Cats: 1')).toBeOnTheScreen()

    await act(() => mapProps().onTouchActiveChange?.(true))
    expect(
      screen.container.queryAll(
        (node) => node.props.scrollEnabled !== undefined,
      )[0].props.scrollEnabled,
    ).toBe(false)
    await act(() => mapProps().onTouchActiveChange?.(false))
    expect(
      screen.container.queryAll(
        (node) => node.props.scrollEnabled !== undefined,
      )[0].props.scrollEnabled,
    ).toBe(true)
    await act(() => mapProps().onSpotPress(sharedSpot))
    expect(screen.getByText(historyCopy.spotSightings)).toBeOnTheScreen()
    // The previously abandoned draft stays non-interactive in the chooser.
    expect(screen.getAllByText('Cats: 1')).toHaveLength(2)
    await user.press(
      screen.getAllByRole('button', { name: /Sighting, Submitted/ }).at(0)!,
    )
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/sighting/[id]',
      params: { id: 'sent' },
    })
    expect(screen.queryByText(historyCopy.spotSightings)).toBeNull()
  })
})
