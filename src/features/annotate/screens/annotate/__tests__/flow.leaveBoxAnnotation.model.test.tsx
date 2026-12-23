import { act, screen, userEvent } from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import { renderRouter } from 'expo-router/testing-library'
import { router, Stack } from 'expo-router'
import { BackHandler, Platform, Text } from 'react-native'
import { createMachine } from 'xstate'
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
import { annotateCopy, commonCopy } from '@/src/shared/config/text'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Flow: leaving Box Annotation from every entry point (#604)
 * The user reaches Box Annotation straight after taking photos, straight after
 * selecting them, or with Add a Cat / Annotate Photos on the Cat List. They
 * draw a box, then leave with Cancel or Back. They land on the screen they
 * came from, with no new cat and no box. It catches a user stuck in Box
 * Annotation, or sent somewhere other than where they started.
 *
 * States:
 * - Origin: Home or Cat List.
 * - Box Annotation: full screen over the origin, one box drawn.
 * - Left: the origin again; no in-progress cat and no box for it.
 * Events: take photos, select photos, Add a Cat, Annotate Photos, Cancel, Back.
 */

jest.mock('react-native-reanimated-carousel', () => 'Carousel')

function CatList() {
  const { autoSkipPending } = useCatListLanding()
  return autoSkipPending ? null : <Text>Cat List</Text>
}

const routes = {
  _layout: () => <Stack />,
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
    annotateFromHome: { on: { CANCEL: 'home', BACK: 'home' } },
    catList: { on: { ADD_CAT: 'annotateFromCatList' } },
    annotateFromCatList: { on: { CANCEL: 'catList', BACK: 'catList' } },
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
    useBoundingBoxStore.getState().addBox('new-cat', 'photo-1', {
      lowerLeftX: 0.1,
      lowerLeftY: 0.5,
      upperRightX: 0.5,
      upperRightY: 0.1,
    })
  })
}

function expectNothingKept(cats: number) {
  expect(useActiveCatFlowStore.getState().activeCatId).toBeNull()
  expect(useBoundingBoxStore.getState().boxes).toEqual({})
  expect(useSubmissionStore.getState().cats).toHaveLength(cats)
}

const expectAnnotate = () =>
  expect(screen.getByText(annotateCopy.doneWithCat)).toBeOnTheScreen()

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
      await userEvent.press(
        screen.getByRole('button', { name: commonCopy.cancel }),
      )
    },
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

it.each(JOURNEYS)('%s, then %s', async (_name, leave, entry, cats) => {
  catsBefore = cats
  if (cats > 0) {
    useSubmissionStore.getState().addCat(observedCat({ local_id: 'saved-cat' }))
  }
  const [path] = model.getPathsFromEvents(
    [...entry, leave].map((type) => ({ type })),
  )
  await path!.test(testParams)
})
