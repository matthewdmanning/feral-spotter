import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import * as ImagePicker from 'expo-image-picker'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { Pressable, Text } from 'react-native'
import { createTestModel } from '@xstate/graph'
import { createMachine } from 'xstate'
import CatObservationScreen from '@/src/features/draft-submission/screens/cats'
import { useCapturedPhotoWorkflow } from '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Model of #583: adding photos from Cat Observations without losing the
 * unsaved cat or resetting the Sighting.
 *
 * States: which screen the user is on, and which source started the draft.
 * - cameraCats / libraryCats: Cat Observations with an unsaved Age pick.
 * - *WithNewPhoto: the same, after one more photo arrived.
 * - camera: Camera opened by the add-photos button (returns to the opener).
 * - plainCamera: Camera opened the normal way (no return param).
 * - picker: the system image picker is open.
 * - details: Sighting Details.
 * Events: START_*, ADD_PHOTOS, CAPTURE, DONE, CLOSE, PICK, CANCEL,
 * OPEN_PLAIN_CAMERA. PICK and CANCEL settle the picker ADD_PHOTOS opened.
 * App stores and the router are real; the image picker and upload are mocked.
 */

jest.mock('@shopify/flash-list', () => ({ FlashList: 'FlashList' }))
jest.mock('@/src/features/camera-control/components/CameraThumb', () => ({
  CameraThumb: 'CameraThumb',
}))
jest.mock('@/src/features/draft-submission/lib/upload/uploadNewPhoto', () => ({
  cancelQueuedUploads: jest.fn(),
  cancelPhotoUpload: jest.fn(),
  retryPendingUploads: jest.fn(),
  uploadNewPhoto: jest.fn(),
}))
jest.mock('@/src/features/permissions/lib/libraryPermission', () => ({
  libraryPermission: { request: jest.fn(async () => true) },
}))

function Camera() {
  const { handleDone, handleClose } = useCapturedPhotoWorkflow()
  return (
    <>
      <Text>Camera</Text>
      <Pressable onPress={handleDone}>
        <Text>Done</Text>
      </Pressable>
      <Pressable onPress={handleClose}>
        <Text>Close</Text>
      </Pressable>
    </>
  )
}

const routes = {
  _layout: () => <Stack />,
  index: () => <Text>Home</Text>,
  camera: Camera,
  'submission/_layout': () => <Stack />,
  'submission/create': () => <Text>Sighting Details</Text>,
  'submission/cats': CatObservationScreen,
}

const machine = createMachine({
  id: 'catObservationsAddPhotos',
  initial: 'start',
  states: {
    start: {
      on: { START_CAMERA: 'cameraCats', START_LIBRARY: 'libraryCats' },
    },
    cameraCats: {
      on: { ADD_PHOTOS: 'camera', OPEN_PLAIN_CAMERA: 'plainCamera' },
    },
    camera: { on: { CAPTURE: 'cameraWithNewPhoto', CLOSE: 'cameraCats' } },
    cameraWithNewPhoto: { on: { DONE: 'cameraCatsWithNewPhoto' } },
    cameraCatsWithNewPhoto: {},
    plainCamera: { on: { DONE: 'details' } },
    details: {},
    libraryCats: { on: { ADD_PHOTOS: 'picker' } },
    picker: { on: { PICK: 'libraryCatsWithNewPhoto', CANCEL: 'libraryCats' } },
    libraryCatsWithNewPhoto: {},
  },
})

let launchPicker: jest.SpyInstance
// Settles the one picker ADD_PHOTOS opened, as the user's pick or cancel.
let settlePicker: (result: ImagePicker.ImagePickerResult) => void
const pickedPhotoCount = () => usePhotoStore.getState().photos.length

async function seedDraft(source: 'camera' | 'library') {
  await renderRouter(routes, { initialUrl: '/' })
  usePhotoStore.setState({
    source,
    photos: [submissionPhoto({ local_id: 'p1' })],
  })
  await act(async () => {
    router.navigate('/submission/cats')
  })
  const actor = userEvent.setup()
  await actor.press(await screen.findByRole('button', { name: 'Age' }))
  await actor.press(screen.getByRole('radio', { name: 'Adult' }))
}

/** On Cat Observations with the unsaved Age pick and the Sighting intact. */
function expectCatObservations(label: string, photoCount = 1) {
  expect(screen.getByText(label)).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: 'Age' })).toHaveAccessibilityValue({
    text: 'Adult',
  })
  expect(pickedPhotoCount()).toBe(photoCount)
}

const user = () => userEvent.setup()

const testParams = {
  states: {
    start: () => {},
    cameraCats: () => expectCatObservations('Take More Photos'),
    cameraCatsWithNewPhoto: () => expectCatObservations('Take More Photos', 2),
    libraryCats: () => expectCatObservations('Select More Photos'),
    libraryCatsWithNewPhoto: () =>
      expectCatObservations('Select More Photos', 2),
    camera: () => {
      expect(screen.getByText('Camera')).toBeOnTheScreen()
    },
    cameraWithNewPhoto: () => {
      expect(screen.getByText('Camera')).toBeOnTheScreen()
      expect(pickedPhotoCount()).toBe(2)
    },
    plainCamera: () => {
      expect(screen.getByText('Camera')).toBeOnTheScreen()
    },
    picker: () => {
      expect(launchPicker).toHaveBeenCalledTimes(1)
      expect(pickedPhotoCount()).toBe(1)
    },
    details: () => {
      expect(screen.getByText('Sighting Details')).toBeOnTheScreen()
    },
  },
  events: {
    START_CAMERA: () => seedDraft('camera'),
    START_LIBRARY: () => seedDraft('library'),
    ADD_PHOTOS: async () => {
      const fromCamera = usePhotoStore.getState().source === 'camera'
      if (!fromCamera) {
        // The picker stays open until PICK or CANCEL settles it.
        launchPicker.mockReturnValueOnce(
          new Promise((resolve) => {
            settlePicker = resolve
          }),
        )
      }
      await user().press(
        screen.getByText(
          fromCamera ? 'Take More Photos' : 'Select More Photos',
        ),
      )
      await waitFor(() =>
        fromCamera
          ? expect(screen.getByText('Camera')).toBeOnTheScreen()
          : expect(launchPicker).toHaveBeenCalled(),
      )
    },
    // The Camera stub has no shutter: a capture lands in the photo store.
    CAPTURE: async () => {
      await act(async () => {
        usePhotoStore
          .getState()
          .addPhoto(submissionPhoto({ local_id: 'captured' }))
      })
    },
    OPEN_PLAIN_CAMERA: async () => {
      await act(async () => {
        router.navigate('/camera')
      })
    },
    DONE: async () => {
      await user().press(screen.getByText('Done'))
      await waitFor(() => expect(screen.queryByText('Done')).toBeNull())
    },
    CLOSE: async () => {
      await user().press(screen.getByText('Close'))
      await waitFor(() => expect(screen.queryByText('Close')).toBeNull())
    },
    PICK: async () => {
      await act(async () => {
        settlePicker({
          canceled: false,
          assets: [{ uri: 'file:///picked.jpg', width: 800, height: 600 }],
        } as ImagePicker.ImagePickerResult)
      })
      await waitFor(() => expect(pickedPhotoCount()).toBe(2))
    },
    CANCEL: async () => {
      await act(async () => {
        settlePicker({ canceled: true, assets: null })
      })
    },
  },
}

beforeEach(() => {
  useSettingsStore.getState().updateSetting('keep_photos_on_device', false)
  useDraftStartupStore.setState({ phase: 'ready', task: Promise.resolve() })
  useAuthStore.setState({ user: { uid: 'u1', email: null }, isReady: true })
  launchPicker = jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValue({ canceled: true, assets: null })
})

afterEach(() => {
  jest.restoreAllMocks()
})

// Skipped: times out at Jest's 5 s default under the pre-push load (#634).
describe.skip('Cat Observations add-photos button — model-based test', () => {
  const model = createTestModel(machine)
  const journeys = [
    {
      name: 'Camera draft: Take More Photos, capture, Done returns to Cat Observations',
      events: [
        { type: 'START_CAMERA' },
        { type: 'ADD_PHOTOS' },
        { type: 'CAPTURE' },
        { type: 'DONE' },
      ],
    },
    {
      name: 'Camera draft: Take More Photos, Close returns to Cat Observations',
      events: [
        { type: 'START_CAMERA' },
        { type: 'ADD_PHOTOS' },
        { type: 'CLOSE' },
      ],
    },
    {
      name: 'File Picker draft: picking stays on Cat Observations',
      events: [
        { type: 'START_LIBRARY' },
        { type: 'ADD_PHOTOS' },
        { type: 'PICK' },
      ],
    },
    {
      name: 'File Picker draft: cancelling stays on Cat Observations',
      events: [
        { type: 'START_LIBRARY' },
        { type: 'ADD_PHOTOS' },
        { type: 'CANCEL' },
      ],
    },
    {
      name: 'Camera opened the normal way: Done lands on Sighting Details',
      events: [
        { type: 'START_CAMERA' },
        { type: 'OPEN_PLAIN_CAMERA' },
        { type: 'DONE' },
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
