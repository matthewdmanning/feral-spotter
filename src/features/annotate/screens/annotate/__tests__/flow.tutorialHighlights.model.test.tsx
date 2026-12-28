import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import React from 'react'
import { StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createMachine } from 'xstate'
import AnnotateScreen from '@/src/features/annotate/screens/annotate'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import {
  annotateCopy,
  commonCopy,
  tutorialCopy,
} from '@/src/shared/config/text'
import { darkTheme } from '@/src/shared/config/themes'
import { useTutorialStore } from '@/src/shared/hooks/useTutorialStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: the Box Annotation Tutorial points at the real controls (#601)
 * On first entry the user walks the five steps. Each one rings the control it
 * talks about on the screen itself, and the screen stays visible behind the
 * card. It catches the walkthrough going back to text over a dark screen, or
 * a ring left on after the Tutorial closes.
 *
 * States:
 * - Welcome: the crop box is ringed.
 * - Frame: the photo area is ringed.
 * - Adjust: the four edge handles are ringed.
 * - Confirm: the center dot and Done With This Cat are ringed.
 * - Done: Done With This Cat is ringed.
 * - Closed: nothing is ringed.
 * Events: the step's button, Skip.
 */

jest.mock('expo-router', () =>
  jest.requireActual('@/src/test-utils/routerMock').createRouterMock(),
)
// The carousel is a native pager: show its first slide.
jest.mock('react-native-reanimated-carousel', () => ({
  __esModule: true,
  default: ({
    data,
    renderItem,
  }: {
    data: unknown[]
    renderItem: (info: { item: unknown }) => React.ReactNode
  }) => renderItem({ item: data[0] }),
}))

const TARGETS = ['box', 'photo', 'handle', 'dot', 'doneButton'] as const

/** How many of each control are ringed. */
function ringed() {
  return Object.fromEntries(
    TARGETS.flatMap((target) => {
      const found = screen.queryAllByTestId(`tutorial-highlight-${target}`)
      for (const node of found) {
        expect(StyleSheet.flatten(node.props.style).boxShadow).toContain(
          darkTheme.colors.highlight,
        )
      }
      return found.length ? [[target, found.length]] : []
    }),
  )
}

const step = (title: string, expected: Record<string, number>) => () => {
  expect(screen.getByText(title)).toBeOnTheScreen()
  expect(ringed()).toEqual(expected)
}

const machine = createMachine({
  id: 'tutorialHighlights',
  initial: 'welcome',
  states: {
    welcome: { on: { NEXT: 'frame', SKIP: 'closed' } },
    frame: { on: { NEXT: 'adjust', SKIP: 'closed' } },
    adjust: { on: { NEXT: 'confirm', SKIP: 'closed' } },
    confirm: { on: { NEXT: 'done', SKIP: 'closed' } },
    done: { on: { NEXT: 'closed' } },
    closed: {},
  },
})

/** The button that advances each step, in order. */
const STEP_BUTTONS = [
  tutorialCopy.welcome,
  tutorialCopy.frame,
  tutorialCopy.adjust,
  tutorialCopy.confirm,
  tutorialCopy.done,
]
let current = 0

const testParams = {
  states: {
    welcome: step(tutorialCopy.welcome.title, { box: 1 }),
    frame: step(tutorialCopy.frame.title, { photo: 1 }),
    adjust: step(tutorialCopy.adjust.title, { handle: 4 }),
    confirm: step(tutorialCopy.confirm.title, { dot: 1, doneButton: 1 }),
    done: step(tutorialCopy.done.title, { doneButton: 1 }),
    closed: () => {
      expect(screen.queryByText(commonCopy.skip)).toBeNull()
      expect(ringed()).toEqual({})
    },
  },
  events: {
    NEXT: async () => {
      await userEvent.press(
        screen.getByRole('button', {
          name: STEP_BUTTONS[current++]!.primaryLabel,
        }),
      )
    },
    SKIP: async () => {
      await userEvent.press(screen.getByText(commonCopy.skip))
    },
  },
}

beforeEach(async () => {
  current = 0
  useTutorialStore.setState({ annotation_tutorial_status: 'unseen' })
  usePhotoStore.setState({ photos: [submissionPhoto()], source: 'camera' })
  await render(<AnnotateScreen />, { wrapper: GestureHandlerRootView })
  // The photo area mounts once it has a height.
  await fireEvent(screen.getByTestId('annotate-photo-area'), 'layout', {
    nativeEvent: { layout: { width: 400, height: 600, x: 0, y: 0 } },
  })
  expect(screen.getByText(annotateCopy.doneWithCat)).toBeOnTheScreen()
})

const model = createTestModel(machine)

const next = (times: number) => Array<string>(times).fill('NEXT')

itSlow.each([
  ['every step through Finish', next(5)],
  ['Skip part way', [...next(2), 'SKIP']],
])('%s', async (_name, events) => {
  const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
  await path!.test(testParams)
})
