import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import { Directory, File } from 'expo-file-system'
import { http, HttpResponse } from 'msw'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { authProvider } from '@/src/features/auth/lib'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { server } from '@/src/test-utils/mswServer'
import { queryWrapper } from '@/src/test-utils/queryClient'

/**
 * Flow: Download My Data
 * A signed-in user on Privacy and Data taps Download My Data, picks a
 * folder, and gets one JSON file of what the server holds about them.
 * Why it matters: a failed or cancelled download must save nothing, and a
 * second download must not overwrite the first copy.
 *
 * States:
 * - Privacy and Data: "Your Data" card with Download My Data.
 * - Picking: the OS folder picker; cancel leaves the screen as it was.
 * - Downloading: the button is busy.
 * - Saved: "Data downloaded" names the file; the file holds the server's copy.
 * - Failed: "Could not download data"; no file.
 * Events: tap Download My Data, pick or cancel a folder, server answers or
 * fails, tap again.
 */

const URL = 'https://functions.example.com/exportUserData'
jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  EXPORT_USER_DATA_URL: 'https://functions.example.com/exportUserData',
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const COPY = { formatVersion: 1, sightings: [{ submissionId: 's1' }] }
const folder = new Directory('file:///mock/picked/directory')
const dialog = () => useUIStore.getState().dialog
const savedNames = () =>
  folder
    .list()
    .map((entry) => entry.name)
    .sort()

const download = async () => {
  await userEvent.press(
    screen.getByRole('button', { name: 'Download My Data' }),
  )
}

beforeEach(async () => {
  if (!folder.exists) folder.create({ intermediates: true })
  for (const entry of folder.list()) entry.delete()
  await authProvider.signInWithEmail('me@example.com', 'secret')
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
})

afterEach(() => authProvider.signOut())

it('saves the server copy, and a second download keeps the first file', async () => {
  let requests = 0
  server.use(
    http.post(URL, () => {
      requests++
      return HttpResponse.json({ result: COPY })
    }),
  )

  await download()
  await waitFor(() => expect(dialog()?.title).toBe('Data downloaded'))
  const [first] = savedNames()
  expect(dialog()?.message).toContain(first)
  expect(JSON.parse(new File(folder, first).textSync())).toEqual(COPY)

  useUIStore.setState({ dialog: null })
  await download()
  await waitFor(() => expect(savedNames()).toHaveLength(2))
  expect(requests).toBe(2)
})

it('a server failure saves nothing and says so', async () => {
  server.use(http.post(URL, () => HttpResponse.json({}, { status: 500 })))

  await download()

  await waitFor(() => expect(dialog()?.title).toBe('Could not download data'))
  expect(savedNames()).toEqual([])
})

it('cancelling the folder picker asks the server for nothing', async () => {
  let requests = 0
  server.use(
    http.post(URL, () => {
      requests++
      return HttpResponse.json({ result: COPY })
    }),
  )
  jest
    .spyOn(Directory, 'pickDirectoryAsync')
    .mockRejectedValue(new Error('cancelled'))

  await download()

  expect(requests).toBe(0)
  expect(dialog()).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Download My Data' }),
  ).toBeOnTheScreen()
})
