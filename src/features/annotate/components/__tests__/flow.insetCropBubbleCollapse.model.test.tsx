import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { act, userEvent, render } from '@testing-library/react-native'
import { createMachine } from 'xstate'
import { createTestModel } from '@xstate/graph'
import { InsetCropBubble } from '@/src/features/annotate/components/InsetCropBubble'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Flow: expanding and collapsing the cat photo preview (#202)
 * While describing a cat, the user expands the crop preview and collapses it
 * again. The host keeps space reserved until the collapse animation ends, so
 * the bubble cannot slide over the cat's title.
 *
 * States:
 * - Collapsed: preview is docked and host reservation is settled.
 * - Expanding: preview opens; host reservation grows immediately.
 * - Expanded: preview is open and host reservation is released.
 * - Collapsing: preview closes; host reservation remains until animation ends.
 * Events: tap preview, animation nearing completion, animation finished.
 */
jest.mock('expo-image', () => ({
  Image: () => null,
}))

const BOX = {
  lowerLeftX: 0.1,
  lowerLeftY: 0.7,
  upperRightX: 0.3,
  upperRightY: 0.5,
}

beforeEach(() => {
  usePhotoStore.setState({
    ...usePhotoStore.getInitialState(),
    photos: [
      submissionPhoto({ uri: 'file://photo-1.jpg', width: 1000, height: 1000 }),
    ],
  })
  useBoundingBoxStore.setState(useBoundingBoxStore.getInitialState())
  // Another cat is seeded first so an unfiltered first-box lookup is observable.
  useBoundingBoxStore.getState().addBox('cat-2', 'photo-1', {
    lowerLeftX: 0.1,
    lowerLeftY: 0.9,
    upperRightX: 0.9,
    upperRightY: 0.1,
  })
  useBoundingBoxStore.getState().addBox('cat-1', 'photo-1', BOX)
})

const collapseFlowMachine = createMachine({
  id: 'insetCropBubbleCollapseFlow',
  initial: 'mountedCollapsed',
  states: {
    mountedCollapsed: { on: { PRESS: 'expanding' } },
    expanding: { on: { ALMOST_FINISHED: 'expandingBeforeFinish' } },
    expandingBeforeFinish: { on: { FINISH: 'expanded' } },
    expanded: { on: { PRESS: 'collapsing' } },
    collapsing: { on: { ALMOST_FINISHED: 'collapsingBeforeFinish' } },
    collapsingBeforeFinish: { on: { FINISH: 'collapsedDocked' } },
    collapsedDocked: { on: { PRESS: 'expanding' } },
  },
})

describe('InsetCropBubble — collapse/expand flow (#202)', () => {
  let onSettledChange: jest.Mock
  let getByTestId: Awaited<ReturnType<typeof render>>['getByTestId']

  beforeEach(async () => {
    jest.useFakeTimers()
    onSettledChange = jest.fn()
    const result = await render(
      <InsetCropBubble
        catId="cat-1"
        edge="top-right"
        onSettledChange={onSettledChange}
      />,
    )
    getByTestId = result.getByTestId
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  const model = createTestModel(collapseFlowMachine)

  const press = () => userEvent.press(getByTestId('inset-crop-bubble'))

  const expectSignals = (collapsed: boolean, settled: boolean) => {
    expect(onSettledChange).toHaveBeenLastCalledWith(settled)
    expect(getByTestId('inset-crop-bubble').props.accessibilityLabel).toBe(
      collapsed && settled
        ? 'Expand cat photo preview'
        : 'Collapse cat photo preview',
    )
  }

  const expectCollapsing = () => {
    // The button immediately offers expansion again, but the host keeps its
    // title fade until the slide finishes.
    expect(onSettledChange).toHaveBeenLastCalledWith(false)
    expect(getByTestId('inset-crop-bubble').props.accessibilityLabel).toBe(
      'Expand cat photo preview',
    )
  }

  const testParams = {
    states: {
      mountedCollapsed: () => expectSignals(true, true),
      expanding: () => expectSignals(false, true),
      expandingBeforeFinish: () => expectSignals(false, true),
      expanded: () => expectSignals(false, false),
      collapsing: expectCollapsing,
      collapsingBeforeFinish: expectCollapsing,
      collapsedDocked: () => expectSignals(true, true),
    },
    events: {
      PRESS: () => press(),
      ALMOST_FINISHED: async () => {
        await act(() => jest.advanceTimersByTime(219))
      },
      FINISH: async () => {
        await act(() => jest.advanceTimersByTime(1))
      },
    },
  }

  const journeys = [
    {
      // Its first six events are the expand-then-dock journey, so every
      // state on that path is asserted here too.
      name: 're-expansion reports eagerly to the layout and waits for the slide before fading the title',
      events: [
        { type: 'PRESS' },
        { type: 'ALMOST_FINISHED' },
        { type: 'FINISH' },
        { type: 'PRESS' },
        { type: 'ALMOST_FINISHED' },
        { type: 'FINISH' },
        { type: 'PRESS' },
        { type: 'ALMOST_FINISHED' },
        { type: 'FINISH' },
      ],
    },
  ]

  journeys.forEach(({ name, events }) => {
    it(name, async () => {
      const [path] = model.getPathsFromEvents(events)
      await path.test(testParams)
    })
  })
})
