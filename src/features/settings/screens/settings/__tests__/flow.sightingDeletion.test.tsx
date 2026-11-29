import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import SettingsScreen from '@/src/features/settings/screens/settings'
import { authProvider } from '@/src/features/auth/lib'
import * as draft from '@/src/features/draft-submission/lib/draft'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import {
  createSubmissionCache,
  getAllSubmissionCaches,
  updateSubmissionCache,
} from '@/src/shared/lib/submissionCache'
import { queryWrapper } from '@/src/test-utils/queryClient'
import {
  AmbiguousDeletionError,
  DeletionRefusedError,
  RecentSignInRequiredError,
  deleteSightingsOnServer,
} from '@/src/workflows/sighting-deletion/lib/sightingDeletion'

/**
 * Flow: delete my Sightings from Settings (#537)
 * A signed-in user opens Settings and deletes all their Sightings but keeps
 * the account. They confirm their identity (a password, or the provider's
 * own sheet), the server erases the Sightings, and the device forgets the
 * sent ones. Why it matters: a cancelled, refused or unconfirmed deletion
 * must leave the list as it was, an unsent draft must always survive, and
 * the account must never be touched.
 *
 * States:
 * - Settings: the "Your Data" card shows Delete My Sightings; hidden when
 *   the feature has no URL or nobody is signed in.
 * - Warning: "Delete your Sightings?"; account, device photos and unsent
 *   draft stay; deletion does not recall data already used.
 * - Password: "Confirm your password"; provider accounts skip it.
 * - Deleting: busy; cannot be dismissed.
 * - Deleted: "Sightings deleted"; the sent Sightings are gone from the
 *   device list; still signed in; the draft stays.
 * - Blocked: a send is running; "Could not delete Sightings", retry later.
 * - Failed / unconfirmed / sign in again: "Could not delete Sightings";
 *   the list is unchanged.
 * Events: tap Delete My Sightings, Cancel, confirm, type the password,
 * provider sheet failure, server success, refusal, lost answer, stale
 * sign-in.
 */

let mockUrl: string | undefined
jest.mock('@/src/shared/config/constants', () => {
  const actual = jest.requireActual('@/src/shared/config/constants')
  return Object.defineProperty({ ...actual }, 'DELETE_SIGHTINGS_URL', {
    get: () => mockUrl,
    enumerable: true,
  })
})

jest.mock('@/src/workflows/sighting-deletion/lib/sightingDeletion', () => ({
  deleteSightingsOnServer: jest.fn(),
  RecentSignInRequiredError: class extends Error {},
  DeletionRefusedError: class extends Error {},
  AmbiguousDeletionError: class extends Error {},
}))

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}))

const deleteOnServer = jest.mocked(deleteSightingsOnServer)

async function seedRows() {
  const uid = authProvider.getCurrentUser()!.uid
  await createSubmissionCache('sent', {
    location_method: 'device',
    time_method: 'device',
  })
  await updateSubmissionCache('sent', { status: 'Submitted', user_id: uid })
  await createSubmissionCache('draft', {
    location_method: 'device',
    time_method: 'device',
  })
}

const rowIds = async () => (await getAllSubmissionCaches()).map((r) => r.id)

async function openWarning() {
  await render(<SettingsScreen />, { wrapper: queryWrapper().wrapper })
  await userEvent.press(
    screen.getByRole('button', { name: 'Delete My Sightings' }),
  )
}

const pressConfirm = () =>
  userEvent.press(
    screen.getAllByRole('button', { name: 'Delete My Sightings' }).at(-1)!,
  )

async function confirmWithPassword() {
  await pressConfirm()
  await userEvent.type(screen.getByLabelText('Password'), 'secret')
  await pressConfirm()
}

const dialog = () => useUIStore.getState().dialog

beforeEach(async () => {
  mockUrl = 'https://functions.example.com/deleteSightings'
  deleteOnServer.mockReset().mockResolvedValue(undefined)
  await AsyncStorage.clear()
  await authProvider.signInWithEmail('me@example.com', 'secret')
  await seedRows()
})

afterEach(() => {
  jest.restoreAllMocks()
  return authProvider.signOut()
})

it('hides the card without the URL', async () => {
  mockUrl = undefined
  await render(<SettingsScreen />, { wrapper: queryWrapper().wrapper })
  expect(screen.queryByText('Your Data')).toBeNull()
})

it('hides the card when nobody is signed in', async () => {
  await authProvider.signOut()
  await render(<SettingsScreen />, { wrapper: queryWrapper().wrapper })
  expect(screen.queryByText('Your Data')).toBeNull()
})

it('Cancel on either step deletes nothing', async () => {
  await openWarning()
  expect(screen.getByText('Delete your Sightings?')).toBeOnTheScreen()
  await userEvent.press(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Delete your Sightings?')).toBeNull()

  await userEvent.press(
    screen.getByRole('button', { name: 'Delete My Sightings' }),
  )
  await pressConfirm()
  await userEvent.press(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(deleteOnServer).not.toHaveBeenCalled()
  expect(await rowIds()).toEqual(expect.arrayContaining(['sent', 'draft']))
})

it('a password account deletes its Sightings, keeps the draft and the account', async () => {
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Sightings deleted'))
  expect(deleteOnServer).toHaveBeenCalledWith(
    authProvider.getCurrentUser()!.uid,
  )
  expect(await rowIds()).toEqual(['draft'])
  expect(authProvider.getCurrentUser()).not.toBeNull()
  expect(screen.queryByLabelText('Password')).toBeNull()
})

it('a provider account re-signs through the provider and never sees the password step', async () => {
  jest.spyOn(authProvider, 'signInMethod').mockReturnValue('google')
  const reauth = jest.spyOn(authProvider, 'reauthenticate').mockResolvedValue()
  await openWarning()
  await pressConfirm()

  await waitFor(() => expect(dialog()?.title).toBe('Sightings deleted'))
  expect(reauth).toHaveBeenCalled()
  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(await rowIds()).toEqual(['draft'])
})

it('a provider failure never opens the password step and deletes nothing', async () => {
  jest.spyOn(authProvider, 'signInMethod').mockReturnValue('google')
  jest
    .spyOn(authProvider, 'reauthenticate')
    .mockRejectedValueOnce(
      Object.assign(new Error('bad'), { code: 'auth/invalid-credential' }),
    )
  await openWarning()
  await pressConfirm()

  await waitFor(() =>
    expect(dialog()?.title).toBe('Could not delete Sightings'),
  )
  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(deleteOnServer).not.toHaveBeenCalled()
  expect(await rowIds()).toEqual(expect.arrayContaining(['sent', 'draft']))
})

it('while deleting, the dialog cannot be dismissed', async () => {
  let finish!: () => void
  deleteOnServer.mockReturnValue(new Promise<void>((r) => (finish = r)))
  await openWarning()
  await confirmWithPassword()

  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled(),
  )
  expect(deleteOnServer).toHaveBeenCalledTimes(1)
  expect(await rowIds()).toEqual(expect.arrayContaining(['sent']))

  finish()
  await waitFor(() => expect(dialog()?.title).toBe('Sightings deleted'))
})

it.each([
  [
    'refused',
    () => new DeletionRefusedError('no'),
    'Something went wrong. Please try again.',
  ],
  [
    'recent sign-in required',
    () => new RecentSignInRequiredError(),
    'Sign in again, then delete your Sightings.',
  ],
  [
    'lost answer',
    () => new AmbiguousDeletionError('lost'),
    'We could not confirm the deletion. Your Sightings list will refresh from the server.',
  ],
])('%s: keeps the list and says so', async (_, makeError, message) => {
  deleteOnServer.mockRejectedValue(makeError())
  await openWarning()
  await confirmWithPassword()

  await waitFor(() =>
    expect(dialog()?.title).toBe('Could not delete Sightings'),
  )
  expect(dialog()?.message).toBe(message)
  expect(await rowIds()).toEqual(expect.arrayContaining(['sent', 'draft']))
  expect(authProvider.getCurrentUser()).not.toBeNull()
})

it('is blocked while a send is running', async () => {
  jest.spyOn(draft, 'isDraftBusy').mockReturnValue(true)
  await openWarning()

  expect(screen.queryByText('Delete your Sightings?')).toBeNull()
  expect(dialog()?.title).toBe('Could not delete Sightings')
  expect(dialog()?.message).toBe(
    'A Sighting is being sent. Try again after it has finished.',
  )
  expect(deleteOnServer).not.toHaveBeenCalled()
})
