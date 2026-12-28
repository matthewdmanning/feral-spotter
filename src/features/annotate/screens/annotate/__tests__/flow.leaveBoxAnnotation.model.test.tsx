import {
  act,
  fireEvent,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import { renderRouter } from 'expo-router/testing-library'
import { router, Stack } from 'expo-router'
import { BackHandler, Platform, Text } from 'react-native'
import { GestureHandlerRootView, State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { createMachine } from 'xstate'
import {
  EDGE_BACK_LOWER_TEST_ID,
  EDGE_BACK_UPPER_TEST_ID,
} from '@/src/features/annotate/components/EdgeBackSwipe'
import AnnotateScreen from '@/src/features/annotate/screens/annotate'
import { useTutorialStore } from '@/src/shared/hooks/useTutorialStore'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import {
  startCatPass,
  useCatListLanding,
} from '@/src/features/draft-submission/hooks/catPass'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import {
  annotateCopy,
  commonCopy,
  submissionCopy,
} from '@/src/shared/config/text'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { boundingBox } from '@/src/test-utils/boxFixtures'
import { observedCat } from '@/src/test-utils/catFixtures'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import { itSlow } from '@/src/test-utils/slowTests'

/**
 * Flow: leaving Box Annotation from every entry point (#604)
 * The user reaches Box Annotation straight after taking photos, straight after
 * selecting them, or with Add a Cat / Annotate Photos on the Cat List. They
 * draw a box, then leave with Cancel or Back. A warning asks first; after
 * agreeing they land on the screen they came from, with no new cat and no
 * box. With nothing marked they leave at once. On iOS a swipe from the left
 * edge does what Back does, over the photo and over the bars above and below
 * it. Finishing with only Not in Photo marks asks as well. It catches a user stuck in Box Annotation, sent
 * somewhere other than where they started, or losing boxes unasked.
 *
 * States:
 * - Origin: Home or Cat List.
 * - Box Annotation: full screen over the origin, one box drawn.
 * - Warning: "Remove this cat?" open over Box Annotation; the box is intact.
 * - Left: the origin again; no in-progress cat and no box for it.
 * Events: take photos, select photos, Add a Cat, Annotate Photos, Cancel, Back,
 * stay, leave, edge swipe (iOS).
 */

// Draws nothing, but takes the scrollTo that moving between photos calls.
jest.mock('react-native-reanimated-carousel', () => {
  const { useImperativeHandle } = jest.requireActual('react')
  return function Carousel({ ref }: { ref: React.Ref<unknown> }) {
    useImperativeHandle(ref, () => ({ scrollTo: () => {} }), [])
    return null
  }
})

function CatList() {
  const { autoSkipPending } = useCatListLanding()
  return autoSkipPending ? null : <Text>Cat List</Text>
}

const routes = {
  _layout: () => (
    <GestureHandlerRootView>
      <Stack />
    </GestureHandlerRootView>
  ),
  index: () => <Text>Home</Text>,
  camera: () => <Text>Camera</Text>,
  'submission/_layout': () => <Stack />,
  'submission/create': CatList,
  'submission/annotate': AnnotateScreen,
}

const machine = createMachine({
  id: 'leaveBoxAnnotation',
  initial: 'home',
  states: {
    home: {
      on: {
        TAKE_PHOTOS: 'annotateFromHome',
        SELECT_PHOTOS: 'annotateFromHome',
        OPEN_CAT_LIST: 'catList',
      },
    },
    annotateFromHome: {
      on: { CANCEL: 'warningFromHome', BACK: 'warningFromHome' },
    },
    warningFromHome: { on: { STAY: 'annotateFromHome', LEAVE: 'home' } },
    catList: { on: { ADD_CAT: 'annotateFromCatList' } },
    annotateFromCatList: {
      on: { CANCEL: 'warningFromCatList', BACK: 'warningFromCatList' },
    },
    warningFromCatList: {
      on: { STAY: 'annotateFromCatList', LEAVE: 'catList' },
    },
  },
})

type BackListener = Parameters<typeof BackHandler.addEventListener>[1]
let backPress: BackListener[] = []

async function run(step: () => void) {
  await act(async () => {
    step()
  })
}

async function drawBox() {
  await run(() => {
    useActiveCatFlowStore.getState().setActiveCatId('new-cat')
    useBoundingBoxStore.getState().addBox('new-cat', 'photo-1', boundingBox())
  })
}

function expectNothingKept(cats: number) {
  expect(useActiveCatFlowStore.getState().activeCatId).toBeNull()
  expect(useBoundingBoxStore.getState().boxes).toEqual({})
  expect(useSubmissionStore.getState().cats).toHaveLength(cats)
}

const expectAnnotate = () =>
  expect(screen.getByText(annotateCopy.doneWithCat)).toBeOnTheScreen()

const dialogTitle = () => useUIStore.getState().dialog?.title

const expectWarning = () => {
  expect(dialogTitle()).toBe(submissionCopy.cat.removeTitle)
  expectAnnotate()
  expect(useActiveCatFlowStore.getState().activeCatId).toBe('new-cat')
  expect(useBoundingBoxStore.getState().getBoxesForCat('new-cat')).toHaveLength(
    1,
  )
}

const cancel = () =>
  userEvent.press(screen.getByRole('button', { name: commonCopy.cancel }))

let catsBefore = 0

const testParams = {
  states: {
    home: () => {
      expect(screen.getByText('Home')).toBeOnTheScreen()
      expectNothingKept(catsBefore)
    },
    annotateFromHome: expectAnnotate,
    catList: () => {
      expect(screen.getByText('Cat List')).toBeOnTheScreen()
      expectNothingKept(catsBefore)
    },
    annotateFromCatList: expectAnnotate,
    warningFromHome: expectWarning,
    warningFromCatList: expectWarning,
  },
  events: {
    // Camera Done: pops to Sighting Details, which replaces the Camera.
    TAKE_PHOTOS: async () => {
      await run(() => router.navigate('/camera'))
      await run(() => router.dismissTo('/submission/create'))
      await drawBox()
    },
    // A library pick opens Sighting Details over Home.
    SELECT_PHOTOS: async () => {
      await run(() => router.navigate('/submission/create'))
      await drawBox()
    },
    // The Cat List as it stands after a removed last cat: no auto-skip.
    OPEN_CAT_LIST: async () => {
      await run(() =>
        router.navigate({
          pathname: '/submission/create',
          params: { noAutoSkip: '1' },
        }),
      )
    },
    ADD_CAT: async () => {
      await run(startCatPass)
      await drawBox()
    },
    CANCEL: async () => {
      await cancel()
    },
    STAY: () => pressDialogButton(commonCopy.cancel),
    LEAVE: () => pressDialogButton(submissionCopy.cat.abandonAction),
    BACK: async () => {
      await run(() => {
        // Android runs the newest subscriber first and stops at `true`.
        for (const handler of [...backPress].reverse()) {
          if (handler({} as Parameters<BackListener>[0])) return
        }
        router.back()
      })
    },
  },
}

beforeEach(async () => {
  // useBackHandler subscribes on Android only.
  jest.replaceProperty(Platform, 'OS', 'android')
  backPress = []
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, handler) => {
      backPress.push(handler)
      return {
        remove: () => {
          backPress = backPress.filter((h) => h !== handler)
        },
      }
    })
  useTutorialStore.setState({ annotation_tutorial_status: 'completed' })
  useSubmissionStore.getState().clearDraft()
  useActiveCatFlowStore.getState().setActiveCatId(null)
  useBoundingBoxStore.getState().clearAll()
  usePhotoStore.setState({ photos: [submissionPhoto()], source: 'camera' })
  await renderRouter(routes, { initialUrl: '/' })
})

const model = createTestModel(machine)

const ENTRIES = [
  ['the first pass after taking photos', ['TAKE_PHOTOS'], 0],
  ['the first pass after selecting photos', ['SELECT_PHOTOS'], 0],
  ['Annotate Photos with no cat saved', ['OPEN_CAT_LIST', 'ADD_CAT'], 0],
  ['Add a Cat', ['OPEN_CAT_LIST', 'ADD_CAT'], 1],
] as const

const JOURNEYS = ENTRIES.flatMap(([name, entry, cats]) =>
  (['CANCEL', 'BACK'] as const).map(
    (leave) => [name, leave, entry, cats] as const,
  ),
)

itSlow.each(JOURNEYS)('%s, then %s', async (_name, leave, entry, cats) => {
  catsBefore = cats
  if (cats > 0) {
    useSubmissionStore.getState().addCat(observedCat({ local_id: 'saved-cat' }))
  }
  const [path] = model.getPathsFromEvents(
    [...entry, leave, 'LEAVE'].map((type) => ({ type })),
  )
  await path!.test(testParams)
})

it('stays with the box, then leaves on the next Cancel', async () => {
  catsBefore = 0
  const [path] = model.getPathsFromEvents(
    ['SELECT_PHOTOS', 'CANCEL', 'STAY', 'CANCEL', 'LEAVE'].map((type) => ({
      type,
    })),
  )
  await path!.test(testParams)
})

/** Add a Cat over a Cat List that has a saved cat, with no box yet. */
async function openUnmarkedPass() {
  useSubmissionStore.getState().addCat(observedCat({ local_id: 'saved-cat' }))
  await testParams.events.OPEN_CAT_LIST()
  await run(startCatPass)
}

it.each(['CANCEL', 'BACK'] as const)(
  'leaves at once on %s with nothing marked',
  async (leave) => {
    await openUnmarkedPass()

    await testParams.events[leave]()

    expect(dialogTitle()).toBeUndefined()
    expect(screen.getByText('Cat List')).toBeOnTheScreen()
  },
)

it('pops one screen when Cancel is tapped twice and then agreed', async () => {
  await testParams.events.OPEN_CAT_LIST()
  await testParams.events.ADD_CAT()

  await cancel()
  await cancel()
  await testParams.events.LEAVE()

  expect(screen.getByText('Cat List')).toBeOnTheScreen()
  expect(dialogTitle()).toBeUndefined()
})

/** The photo area gets its size, which mounts what lies over the photos. */
const layOutPhotos = () =>
  fireEvent(screen.getByTestId('annotate-photo-area'), 'layout', {
    nativeEvent: { layout: { width: 400, height: 800 } },
  })

async function edgeSwipe(testId: string, translationX = 120) {
  await run(() =>
    fireGestureHandler(getByGestureTestId(testId), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX },
      { state: State.END, translationX },
    ]),
  )
}

it('steps back a photo, then leaves, on an iOS edge swipe', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios')
  usePhotoStore.setState({
    photos: [submissionPhoto(), submissionPhoto({ local_id: 'photo-2' })],
  })
  await openUnmarkedPass()
  await userEvent.press(
    screen.getByRole('button', { name: annotateCopy.notInPhotoAccessibility }),
  )
  expect(screen.getByText('2 / 2')).toBeOnTheScreen()

  await layOutPhotos()
  await edgeSwipe(EDGE_BACK_UPPER_TEST_ID, 30)
  expect(screen.getByText('2 / 2')).toBeOnTheScreen()

  await edgeSwipe(EDGE_BACK_UPPER_TEST_ID)
  expect(screen.getByText('1 / 2')).toBeOnTheScreen()

  await edgeSwipe(EDGE_BACK_LOWER_TEST_ID)
  expect(dialogTitle()).toBe(submissionCopy.cat.removeTitle)
  await testParams.events.LEAVE()

  expect(screen.getByText('Cat List')).toBeOnTheScreen()
  expectNothingKept(1)
})

it('has no edge swipe area on Android, whose own gesture is Back', async () => {
  await openUnmarkedPass()
  await layOutPhotos()

  expect(
    screen.queryByTestId('edge-back-swipe', { includeHiddenElements: true }),
  ).toBeNull()
})

it.each(['edge-back-top-bar', 'edge-back-bottom-bar'])(
  'goes back from the left edge of %s on iOS, whose buttons still work',
  async (testId) => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    await openUnmarkedPass()
    // Only a touch that starts at the edge may count.
    expect(getByGestureTestId(testId).config.hitSlop).toEqual({
      left: 0,
      width: expect.any(Number),
    })

    await edgeSwipe(testId, 30)
    expectAnnotate()
    await edgeSwipe(testId)
    expect(screen.getByText('Cat List')).toBeOnTheScreen()

    await run(startCatPass)
    await cancel()
    expect(screen.getByText('Cat List')).toBeOnTheScreen()
  },
)

const markNotInPhoto = () =>
  userEvent.press(
    screen.getByRole('button', { name: annotateCopy.notInPhotoAccessibility }),
  )

// Failure caught: marks dropped, and the user sent away, without a word.
it.each([
  ['marking the last photo', 1],
  ['Done With This Cat', 2],
])('asks before %s ends a pass that has no box', async (_name, photos) => {
  usePhotoStore.setState({
    photos: Array.from({ length: photos }, (_, i) =>
      submissionPhoto({ local_id: `photo-${i + 1}` }),
    ),
  })
  await openUnmarkedPass()
  const finish = async () => {
    if (photos === 1) await markNotInPhoto()
    else await userEvent.press(screen.getByText(annotateCopy.doneWithCat))
  }
  if (photos > 1) await markNotInPhoto()

  await finish()
  expect(dialogTitle()).toBe(submissionCopy.cat.noBoxTitle)
  await testParams.events.STAY()
  expectAnnotate()
  expect(Object.keys(useBoundingBoxStore.getState().absences)).toHaveLength(1)

  await finish()
  await testParams.events.LEAVE()
  expect(screen.getByText('Cat List')).toBeOnTheScreen()
  expectNothingKept(1)
  expect(useBoundingBoxStore.getState().absences).toEqual({})
})
