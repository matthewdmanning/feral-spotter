import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import '@shopify/flash-list/jestSetup'
import { createTestModel } from '@xstate/graph'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { File, Paths } from 'expo-file-system'
import { Pressable, Text } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createMachine } from 'xstate'
import AnnotateScreen from '@/src/features/annotate/screens/annotate'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useCapturedPhotoWorkflow } from '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow'
import { catListTitle } from '@/src/features/draft-submission/hooks/catPass'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { showPhotoLimitReached } from '@/src/features/draft-submission/hooks/showPhotoLimitReached'
import CatObservationScreen from '@/src/features/draft-submission/screens/cats'
import CreateScreen from '@/src/features/draft-submission/screens/create'
import ManagePhotosScreen from '@/src/features/draft-submission/screens/photos'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { AlertHost } from '@/src/shared/ui/organisms/AlertHost'
import { observedCat } from '@/src/test-utils/catFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Flow: Manage Photos (#610)
 * The user removes photos from the current Sighting, from any screen that
 * shows them, and may add others. The failures caught: a removed camera file
 * left on disk or a Library original deleted; boxes or cat links left on a
 * removed photo; a saved cat's boxes lost; an unsaved cat or its form answers
 * dropped when opening Manage Photos; Back out of that form losing answers
 * without asking; a save or removal asked about again; the wrong screen
 * afterwards; a full Sighting with no way out.
 *
 * States: the screen the user is on.
 * - details: Sighting Details, with one saved cat boxed on the first photo.
 * - annotate / form: Box Annotation or Cat Observations with an unsaved cat.
 * - limit: the photo-limit popup over Sighting Details with 10 photos.
 * - manage / removed / added: Manage Photos, before and after a change.
 * - camera: Camera, opened from Manage Photos.
 * - ready: Sighting Details after no new photos, headed Submit Sighting.
 * - boxing: Box Annotation after new photos.
 * Events: MANAGE, ADD_AT_LIMIT, REMOVE, ADD, CAPTURE, DONE.
 */

jest.mock('@/src/features/camera-control/components/CameraThumb', () => ({
  CameraThumb: 'CameraThumb',
}))
jest.mock('react-native-reanimated-carousel', () => 'Carousel')
jest.mock('@/src/features/annotate/components/InsetCropBubble', () => ({
  InsetCropBubble: () => null,
  BUBBLE_HEADER_RESERVE: 0,
  COLLAPSED_DIAMETER: 0,
}))
jest.mock('@/src/features/annotate/components/TutorialOverlay', () => ({
  TutorialOverlay: () => null,
}))
// Only the Storage boundary is faked: the upload queue and draft sync are real.
jest.mock('@/src/features/draft-submission/lib/upload/firebaseUpload', () => ({
  uploadSubmissionPhoto: jest.fn(async () => ({
    cloud_storage_path: 'path',
    cloud_storage_url: 'url',
  })),
  deleteSubmissionPhoto: jest.fn(async () => {}),
}))

const cached = (name: string) => new File(Paths.cache, `${name}.jpg`)
const photoIds = () => usePhotoStore.getState().photos.map((p) => p.local_id)

function Camera() {
  const { handleDone } = useCapturedPhotoWorkflow()
  return (
    <>
      <Text>Camera</Text>
      <Pressable onPress={handleDone}>
        <Text>Camera Done</Text>
      </Pressable>
    </>
  )
}

const routes = {
  _layout: () => (
    <GestureHandlerRootView>
      <Stack />
      <AlertHost />
    </GestureHandlerRootView>
  ),
  index: () => <Text>Home</Text>,
  camera: Camera,
  // A JS header, so the title each screen sets can be read.
  'submission/_layout': () => (
    <Stack
      screenOptions={({ route }) => ({
        header: () =>
          route.name === 'create' ? (
            <Text>{catListTitle(route.params)}</Text>
          ) : null,
      })}
    />
  ),
  'submission/create': CreateScreen,
  'submission/cats': CatObservationScreen,
  'submission/annotate': AnnotateScreen,
  'submission/photos': ManagePhotosScreen,
}

const machine = createMachine({
  id: 'managePhotos',
  initial: 'start',
  states: {
    start: {
      on: {
        START_DETAILS: 'details',
        START_ANNOTATE: 'annotate',
        START_FORM: 'form',
        START_FULL: 'full',
      },
    },
    details: { on: { MANAGE: 'manage' } },
    annotate: { on: { MANAGE: 'managePass' } },
    form: { on: { MANAGE: 'managePass' } },
    managePass: { on: { REMOVE: 'removedPass' } },
    removedPass: { on: { DONE: 'returnedToPass' } },
    returnedToPass: {},
    full: { on: { ADD_AT_LIMIT: 'limit' } },
    limit: { on: { MANAGE: 'manage' } },
    manage: { on: { REMOVE: 'removed', ADD: 'camera' } },
    removed: { on: { DONE: 'ready', ADD: 'camera' } },
    camera: { on: { CAPTURE: 'added' } },
    added: { on: { DONE: 'boxing' } },
    ready: {},
    boxing: {},
  },
})

const press = async (label: string) =>
  userEvent.setup().press(screen.getByRole('button', { name: label }))

const box = { lowerLeftX: 0, lowerLeftY: 0, upperRightX: 1, upperRightY: 1 }

async function start(
  href: '/submission/create' | '/submission/annotate',
  n = 2,
) {
  const photos = Array.from({ length: n }, (_, i) => {
    cached(`p${i + 1}`).create({ intermediates: true, overwrite: true })
    return submissionPhoto({
      local_id: `p${i + 1}`,
      uri: cached(`p${i + 1}`).uri,
    })
  })
  usePhotoStore.setState({ source: 'camera', photos, submissionId: 'sub' })
  useSubmissionStore.setState({
    cats: [observedCat({ local_id: 'saved', photo_local_ids: ['p1'] })],
  })
  useBoundingBoxStore.getState().addBox('saved', 'p1', box)
  await renderRouter(routes, { initialUrl: '/' })
  await act(async () => router.navigate('/submission/create'))
  if (href !== '/submission/create') await act(async () => router.push(href))
}

/** An unsaved cat marked on the second photo. */
function boxUnsavedCat() {
  useActiveCatFlowStore.getState().setActiveCatId('unsaved')
  useBoundingBoxStore.getState().addBox('unsaved', 'p2', box)
}

const onManage = () =>
  expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen()

/** The saved cat keeps its boxes on the photos that are left. */
const savedBoxes = () =>
  useBoundingBoxStore.getState().getBoxesForCat('saved').length

const testParams = {
  states: {
    start: () => {},
    details: () => {
      expect(screen.getByText('Sighting Details')).toBeOnTheScreen()
    },
    annotate: () => {
      expect(screen.getByText('Done With This Cat')).toBeOnTheScreen()
    },
    form: () => {
      expect(screen.getByText('Clear')).toBeOnTheScreen()
    },
    managePass: async () => {
      await waitFor(onManage)
      expect(screen.queryByText('Remove this cat?')).toBeNull()
      expect(useActiveCatFlowStore.getState().activeCatId).toBe('unsaved')
      expect(
        useBoundingBoxStore.getState().getBoxesForCat('unsaved'),
      ).toHaveLength(1)
      expect(savedBoxes()).toBe(1)
    },
    removedPass: () => {
      onManage()
      expect(photoIds()).not.toContain('p1')
      expect(cached('p1').exists).toBe(false)
      expect(savedBoxes()).toBe(0)
      expect(
        useBoundingBoxStore.getState().getBoxesForCat('unsaved'),
      ).toHaveLength(1)
      expect(useSubmissionStore.getState().cats).toEqual([
        expect.objectContaining({ local_id: 'saved', photo_local_ids: [] }),
      ])
    },
    returnedToPass: async () => {
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Done' })).toBeNull(),
      )
      expect(useActiveCatFlowStore.getState().activeCatId).toBe('unsaved')
      expect(
        useBoundingBoxStore.getState().getBoxesForCat('unsaved'),
      ).toHaveLength(1)
    },
    full: () => {
      expect(photoIds()).toHaveLength(10)
    },
    limit: () => {
      expect(screen.getByText('Photo limit reached')).toBeOnTheScreen()
    },
    manage: async () => {
      await waitFor(onManage)
      expect(useActiveCatFlowStore.getState().activeCatId).toBeNull()
      expect(useBoundingBoxStore.getState().getBoxesForCat('unsaved')).toEqual(
        [],
      )
      expect(savedBoxes()).toBe(1)
    },
    removed: () => {
      onManage()
      expect(photoIds()).not.toContain('p1')
      expect(cached('p1').exists).toBe(false)
      expect(savedBoxes()).toBe(0)
      expect(useSubmissionStore.getState().cats).toEqual([
        expect.objectContaining({ local_id: 'saved', photo_local_ids: [] }),
      ])
    },
    camera: () => {
      expect(screen.getByText('Camera')).toBeOnTheScreen()
    },
    added: async () => {
      await waitFor(onManage)
      expect(photoIds()).toContain('new')
    },
    ready: async () => {
      await waitFor(() =>
        expect(screen.getByText('Submit Sighting')).toBeOnTheScreen(),
      )
      expect(screen.getByText('Finished!')).toBeOnTheScreen()
    },
    boxing: async () => {
      await waitFor(() =>
        expect(screen.getByText('Done With This Cat')).toBeOnTheScreen(),
      )
      // Then Sighting Details: it is the screen beneath.
      await press('Cancel')
      await waitFor(() =>
        expect(screen.getByText('Finished!')).toBeOnTheScreen(),
      )
    },
  },
  events: {
    START_DETAILS: () => start('/submission/create'),
    START_ANNOTATE: async () => {
      await start('/submission/create')
      boxUnsavedCat()
      await act(async () => router.push('/submission/annotate'))
    },
    START_FORM: async () => {
      await start('/submission/create')
      boxUnsavedCat()
      await act(async () => router.push('/submission/cats'))
    },
    START_FULL: () => start('/submission/create', 10),
    ADD_AT_LIMIT: async () => {
      // The camera refuses an eleventh photo and offers Manage Photos.
      await act(async () => showPhotoLimitReached())
    },
    MANAGE: async () => {
      // From the popup, Sighting Details' own button is behind it.
      if (useUIStore.getState().dialog) await pressDialogButton('Manage Photos')
      else await press('Manage Photos')
    },
    ABANDON: () => press('Remove progress on this cat'),
    REMOVE: async () => {
      await press('Remove photo 1')
      await press('Remove')
    },
    ADD: async () => {
      await press('Take More Photos')
      await waitFor(() => expect(screen.getByText('Camera')).toBeOnTheScreen())
    },
    CAPTURE: async () => {
      await act(async () => {
        usePhotoStore.getState().addPhoto(submissionPhoto({ local_id: 'new' }))
      })
      await userEvent.setup().press(screen.getByText('Camera Done'))
    },
    DONE: () => press('Done'),
  },
}

beforeEach(() => {
  // Prior tests that end on a covered CreateScreen can trigger its
  // no-photos prompt during jest.setup's store reset (before RNTL cleanup).
  useUIStore.getState().dismissDialog()
  useSettingsStore.getState().updateSetting('keep_photos_on_device', false)
  useDraftStartupStore.setState({ phase: 'ready', task: Promise.resolve() })
  useAuthStore.setState({ user: { uid: 'u1', email: null }, isReady: true })
  // The store reset after a test empties the photos under the screens it left
  // mounted, so Sighting Details can ask for photos after that test ended.
  useUIStore.setState({ dialog: null })
})

describe('Manage Photos — model-based test', () => {
  const model = createTestModel(machine)
  const journeys = [
    [
      'from Sighting Details, removing only',
      ['START_DETAILS', 'MANAGE', 'REMOVE', 'DONE'],
    ],
    [
      'new photos go to Box Annotation',
      ['START_DETAILS', 'MANAGE', 'ADD', 'CAPTURE', 'DONE'],
    ],
    [
      'remove and add goes to Box Annotation',
      ['START_DETAILS', 'MANAGE', 'REMOVE', 'ADD', 'CAPTURE', 'DONE'],
    ],
    [
      'from Box Annotation, preserving the unsaved cat and boxes',
      ['START_ANNOTATE', 'MANAGE', 'REMOVE', 'DONE'],
    ],
    [
      'from Cat Observations, preserving the unsaved cat and boxes',
      ['START_FORM', 'MANAGE', 'REMOVE', 'DONE'],
    ],
    [
      'at the photo limit, remove then add',
      [
        'START_FULL',
        'ADD_AT_LIMIT',
        'MANAGE',
        'REMOVE',
        'ADD',
        'CAPTURE',
        'DONE',
      ],
    ],
  ] as const

  journeys.forEach(([name, events]) => {
    it(name, async () => {
      const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
      await path.test(testParams)
    })
  })
})

// A Library pick is the app's cache copy; the original is the user's.
it('removes a Library pick without touching a file outside the app cache', async () => {
  const original = new File(Paths.document, 'DCIM/original.jpg')
  original.create({ intermediates: true, overwrite: true })
  await start('/submission/create')
  usePhotoStore.setState({
    source: 'library',
    photos: [submissionPhoto({ local_id: 'pick', uri: original.uri })],
  })
  await press('Manage Photos')
  await press('Remove photo 1')
  await press('Remove')

  expect(photoIds()).toEqual([])
  expect(original.exists).toBe(true)
})

// Manage Photos keeps the open Cat Form mounted beneath, so unsaved edits
// survive without any destructive prompt.
it('preserves unsaved edits to a saved cat across Manage Photos', async () => {
  await start('/submission/create')
  await act(async () => router.push('/submission/cats?edit=saved'))

  await press('Sex')
  await userEvent.setup().press(screen.getByRole('radio', { name: 'Female' }))
  await press('Manage Photos')
  expect(screen.queryByText('Discard your changes?')).toBeNull()
  await waitFor(onManage)

  await press('Done')
  await waitFor(() => expect(screen.getByText('Female')).toBeOnTheScreen())
})

/** Answers one question on the open Cat Observations form. */
async function chooseSex() {
  await press('Sex')
  await userEvent.setup().press(screen.getByRole('radio', { name: 'Female' }))
}

// The popup opens over the camera or Cat Observations; Manage Photos stays on
// top so nothing unsaved is dropped.
it.each([
  ['over Cat Observations', false],
  ['over the camera', true],
])(
  'preserves unsaved edits from the photo-limit popup %s',
  async (_, fromCamera) => {
    await start('/submission/create', 10)
    await act(async () => router.push('/submission/cats?edit=saved'))
    await chooseSex()
    if (fromCamera) await act(async () => router.push('/camera'))

    await act(async () => showPhotoLimitReached())
    await pressDialogButton('Manage Photos')
    expect(screen.queryByText('Discard your changes?')).toBeNull()
    await waitFor(onManage)
    await press('Done')
    if (fromCamera) await act(async () => router.back())
    await waitFor(() => expect(screen.getByText('Female')).toBeOnTheScreen())
  },
)

it('preserves a described cat that has no boxes across Manage Photos', async () => {
  await start('/submission/create')
  await act(async () => router.push('/submission/cats'))
  await chooseSex()

  await press('Manage Photos')
  expect(screen.queryByText('Discard your changes?')).toBeNull()
  await waitFor(onManage)

  await press('Done')
  await waitFor(() => expect(screen.getByText('Female')).toBeOnTheScreen())
})

it('does not ask about an untouched new form', async () => {
  await start('/submission/create')
  await act(async () => router.push('/submission/cats'))

  await press('Manage Photos')

  expect(screen.queryByText('Discard your changes?')).toBeNull()
  await waitFor(onManage)
})

it('does not ask about a form that is gone', async () => {
  await start('/submission/create')
  await act(async () => router.push('/submission/cats?edit=saved'))
  await chooseSex()
  await act(async () => router.back())
  await pressDialogButton('Discard changes')

  await press('Manage Photos')

  expect(screen.queryByText('Discard your changes?')).toBeNull()
  await waitFor(onManage)
})

const onDetails = () =>
  waitFor(() => expect(screen.getByText('Finished!')).toBeOnTheScreen())
const asked = () => screen.queryByText('Discard your changes?')

describe('leaving Cat Observations with unsaved answers', () => {
  it.each([
    ['edits to a saved cat', '/submission/cats?edit=saved'],
    ['a described cat with no boxes', '/submission/cats'],
  ] as const)('Back asks first about %s', async (_name, href) => {
    await start('/submission/create')
    await act(async () => router.push(href))
    await chooseSex()

    await act(async () => router.back())
    expect(asked()).toBeOnTheScreen()
    await pressDialogButton('Cancel')
    expect(screen.getByText('Female')).toBeOnTheScreen()

    await act(async () => router.back())
    await pressDialogButton('Discard changes')
    await onDetails()
    // The saved cat and its boxes are never what is dropped.
    expect(useSubmissionStore.getState().cats).toHaveLength(1)
    expect(savedBoxes()).toBe(1)
  })

  it('Save leaves without asking', async () => {
    await start('/submission/create')
    await act(async () => router.push('/submission/cats?edit=saved'))
    await chooseSex()

    await press('Save')

    await onDetails()
    expect(asked()).toBeNull()
    expect(useSubmissionStore.getState().cats[0].sex).toBe('female')
  })

  it('removing the cat asks only about the removal', async () => {
    await start('/submission/create')
    await act(async () => router.push('/submission/cats?edit=saved'))
    await chooseSex()

    await press('Remove this Cat')
    await pressDialogButton('Remove')

    await waitFor(() =>
      expect(useSubmissionStore.getState().cats).toHaveLength(0),
    )
    expect(asked()).toBeNull()
    expect(screen.queryByText('Clear')).toBeNull()
  })

  it('returns from Manage Photos without dropping unsaved edits', async () => {
    await start('/submission/create')
    await act(async () => router.push('/submission/cats?edit=saved'))
    await chooseSex()
    await press('Manage Photos')
    await waitFor(onManage)

    await press('Done')

    await waitFor(() => expect(screen.getByText('Female')).toBeOnTheScreen())
    expect(asked()).toBeNull()
  })
})
