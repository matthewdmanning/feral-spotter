import AsyncStorage from '@react-native-async-storage/async-storage'
import { router } from 'expo-router'
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native'
import PrivacyScreen from '@/src/features/settings/screens/settings/PrivacyScreen'
import { authProvider } from '@/src/features/auth/lib'
import * as accountConsent from '@/src/features/auth/lib/accountConsent'
import * as draft from '@/src/features/draft-submission/lib/draft'
import { currentAnalyticsId } from '@/src/shared/analytics/analyticsId'
import * as posthogClient from '@/src/shared/analytics/posthogClient'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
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
  deleteUserDataOnServer,
} from '@/src/workflows/user-data-deletion/lib/userDataDeletion'

/**
 * Flow: Delete My Data from Settings (#537)
 * A signed-in user opens Settings and deletes their data but keeps the
 * account. They confirm their identity (a password, or the provider's own
 * sheet), the server erases the Sightings and analytics data, and the device
 * forgets its draft and Submission rows. Why it matters: a cancelled,
 * refused or unconfirmed deletion must leave the list as it was and restart
 * analytics, another account's rows must survive, and the account must never
 * be touched.
 *
 * States:
 * - Settings: the "Your Data" card shows Delete My Data; hidden when
 *   the feature has no URL or nobody is signed in.
 * - Warning: "Delete your data?"; account and device photos stay;
 *   deletion does not recall data already used.
 * - Password: "Confirm your password"; provider accounts skip it.
 * - Deleting: busy; cannot be dismissed.
 * - Deleted: "Data deleted"; the draft and the user's rows are gone from
 *   the device; still signed in; analytics starts fresh under a new analytics
 *   id (the account's epoch rises to the server's answer). If the draft could
 *   not be discarded, the message says data is still on the device.
 * - Blocked: a send is running; "Could not delete data", retry later.
 * - Failed / unconfirmed / sign in again: "Could not delete data";
 *   the list is unchanged; analytics resumes.
 * Events: tap Delete My Data, Cancel, confirm, type the password,
 * provider sheet failure, server success, refusal, lost answer, stale
 * sign-in.
 */

let mockUrl: string | undefined
jest.mock('@/src/shared/config/constants', () => {
  const actual = jest.requireActual('@/src/shared/config/constants')
  return Object.defineProperty({ ...actual }, 'DELETE_USER_DATA_URL', {
    get: () => mockUrl,
    enumerable: true,
  })
})

jest.mock('@/src/workflows/user-data-deletion/lib/userDataDeletion', () => ({
  deleteUserDataOnServer: jest.fn(),
  RecentSignInRequiredError: class extends Error {},
  DeletionRefusedError: class extends Error {},
  AmbiguousDeletionError: class extends Error {},
}))

jest.mock('@/src/shared/analytics/posthogClient', () => ({
  closePostHogClient: jest.fn(),
  forgetPostHogDevice: jest.fn(),
  resumePostHogClient: jest.fn(),
}))

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
  },
}))

const deleteOnServer = jest.mocked(deleteUserDataOnServer)

async function seedRows() {
  const uid = authProvider.getCurrentUser()!.uid
  await createSubmissionCache('sent', {
    location_method: 'device',
    time_method: 'device',
  })
  await updateSubmissionCache('sent', { status: 'Submitted', user_id: uid })
  await createSubmissionCache('other', {
    location_method: 'device',
    time_method: 'device',
  })
  await updateSubmissionCache('other', {
    status: 'Submitted',
    user_id: 'someone-else',
  })
  await createSubmissionCache('draft', {
    location_method: 'device',
    time_method: 'device',
  })
  await updateSubmissionCache('draft', { user_id: uid })
}

const rowIds = async () => (await getAllSubmissionCaches()).map((r) => r.id)

async function openWarning() {
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
  await userEvent.press(screen.getByRole('button', { name: 'Delete My Data' }))
}

const pressConfirm = () =>
  userEvent.press(
    screen.getAllByRole('button', { name: 'Delete My Data' }).at(-1)!,
  )

async function confirmWithPassword() {
  await pressConfirm()
  await userEvent.type(screen.getByLabelText('Password'), 'secret')
  await pressConfirm()
}

const dialog = () => useUIStore.getState().dialog

beforeEach(async () => {
  mockUrl = 'https://functions.example.com/deleteUserData'
  deleteOnServer.mockReset().mockResolvedValue(1)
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
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
  expect(screen.queryByText('Your Data')).toBeNull()
})

it('hides the card when nobody is signed in', async () => {
  await authProvider.signOut()
  await render(<PrivacyScreen />, { wrapper: queryWrapper().wrapper })
  expect(screen.queryByText('Your Data')).toBeNull()
})

it('Cancel on either step deletes nothing', async () => {
  await openWarning()
  expect(screen.getByText('Delete your data?')).toBeOnTheScreen()
  await userEvent.press(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Delete your data?')).toBeNull()

  await userEvent.press(screen.getByRole('button', { name: 'Delete My Data' }))
  await pressConfirm()
  await userEvent.press(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(router.dismissTo).not.toHaveBeenCalled()
  expect(deleteOnServer).not.toHaveBeenCalled()
  expect(await rowIds()).toEqual(
    expect.arrayContaining(['sent', 'other', 'draft']),
  )
})

it('a password account deletes its data from the device, keeps other accounts and the account', async () => {
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Data deleted'))
  expect(deleteOnServer).toHaveBeenCalledWith(
    authProvider.getCurrentUser()!.uid,
  )
  expect(await rowIds()).toEqual(['other'])
  expect(router.dismissTo).toHaveBeenCalledWith('/')
  expect(await AsyncStorage.getItem('submission_cache_current')).toBeNull()
  expect(authProvider.getCurrentUser()).not.toBeNull()
  expect(screen.queryByLabelText('Password')).toBeNull()
})

it('analytics stops before the request and starts fresh, under a new analytics id, after success', async () => {
  const uid = authProvider.getCurrentUser()!.uid
  useConsentStore.getState().bindChoicesTo(uid)
  // What identification would read when analytics resumes.
  const idWhenResumed: string[] = []
  jest
    .mocked(posthogClient.resumePostHogClient)
    .mockImplementation((resumed) => {
      idWhenResumed.push(currentAnalyticsId(resumed))
    })
  expect(currentAnalyticsId(uid)).toBe(uid)

  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Data deleted'))
  expect(
    jest.mocked(posthogClient.closePostHogClient).mock.invocationCallOrder[0],
  ).toBeLessThan(deleteOnServer.mock.invocationCallOrder[0])
  expect(posthogClient.forgetPostHogDevice).toHaveBeenCalledTimes(1)
  expect(posthogClient.resumePostHogClient).toHaveBeenCalledTimes(1)
  expect(posthogClient.resumePostHogClient).toHaveBeenCalledWith(uid)
  expect(useConsentStore.getState().analyticsEpoch).toBe(1)
  expect(idWhenResumed).toEqual([`${uid}~1`])
})

it('a refused deletion keeps analytics shut until the server is read again', async () => {
  // Finding: the server can have advanced the epoch and erased the old
  // person before refusing, so reopening under the old id reused it.
  const uid = authProvider.getCurrentUser()!.uid
  useConsentStore.getState().bindChoicesTo(uid)
  useConsentStore.getState().restoreChoices(uid, {})
  useConsentStore.getState().noteAnalyticsEpoch(uid, 1)
  const refresh = jest
    .spyOn(accountConsent, 'refreshConsentChoices')
    .mockResolvedValue()
  deleteOnServer.mockRejectedValue(new DeletionRefusedError('no'))
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Could not delete data'))
  expect(posthogClient.closePostHogClient).toHaveBeenCalled()
  expect(posthogClient.resumePostHogClient).not.toHaveBeenCalled()
  expect(posthogClient.forgetPostHogDevice).not.toHaveBeenCalled()
  expect(useConsentStore.getState().verifiedUid).toBeNull()
  expect(refresh).toHaveBeenCalledWith(uid)
})

it('a wrong password resumes analytics: no request was sent', async () => {
  const uid = authProvider.getCurrentUser()!.uid
  jest
    .spyOn(authProvider, 'reauthenticate')
    .mockRejectedValueOnce(
      Object.assign(new Error('wrong'), { code: 'auth/wrong-password' }),
    )
  await openWarning()
  await confirmWithPassword()

  await waitFor(() =>
    expect(dialog()?.message).toBe('That password is not correct.'),
  )
  expect(deleteOnServer).not.toHaveBeenCalled()
  expect(posthogClient.resumePostHogClient).toHaveBeenCalledWith(uid)
})

it('offers a forgotten password a reset email', async () => {
  const reset = jest
    .spyOn(authProvider, 'sendPasswordReset')
    .mockResolvedValue()
  await openWarning()
  await pressConfirm()
  await userEvent.press(
    screen.getByRole('button', {
      name: 'Forgot your password? Email me a reset link',
    }),
  )

  await waitFor(() => expect(reset).toHaveBeenCalledTimes(1))
  expect(deleteOnServer).not.toHaveBeenCalled()
})

it('a lost answer keeps analytics shut until the server is read again', async () => {
  // The server may have moved the account to a new analytics id: nothing
  // may send under the old, possibly erased one.
  const uid = authProvider.getCurrentUser()!.uid
  useConsentStore.getState().bindChoicesTo(uid)
  useConsentStore.getState().restoreChoices(uid, {})
  const refresh = jest
    .spyOn(accountConsent, 'refreshConsentChoices')
    .mockResolvedValue()
  deleteOnServer.mockRejectedValue(new AmbiguousDeletionError('lost'))
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Could not delete data'))
  expect(posthogClient.closePostHogClient).toHaveBeenCalled()
  expect(posthogClient.resumePostHogClient).not.toHaveBeenCalled()
  expect(useConsentStore.getState().verifiedUid).toBeNull()
  expect(refresh).toHaveBeenCalledWith(uid)
})

it('a draft that cannot be discarded says some data is still on the device', async () => {
  jest.spyOn(draft, 'discardDraft').mockResolvedValue(false)
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Data deleted'))
  expect(dialog()?.message).toBe(
    'Your data was deleted from our servers. Some of it is still on this device. Try Delete My Data again after any sending has finished.',
  )
  expect(await rowIds()).toEqual(['other'])
  expect(router.dismissTo).not.toHaveBeenCalled()
})

it('a provider account re-signs through the provider and never sees the password step', async () => {
  jest.spyOn(authProvider, 'signInMethod').mockReturnValue('google')
  const reauth = jest.spyOn(authProvider, 'reauthenticate').mockResolvedValue()
  await openWarning()
  await pressConfirm()

  await waitFor(() => expect(dialog()?.title).toBe('Data deleted'))
  expect(reauth).toHaveBeenCalled()
  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(await rowIds()).toEqual(['other'])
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

  await waitFor(() => expect(dialog()?.title).toBe('Could not delete data'))
  expect(screen.queryByLabelText('Password')).toBeNull()
  expect(deleteOnServer).not.toHaveBeenCalled()
  expect(await rowIds()).toEqual(
    expect.arrayContaining(['sent', 'other', 'draft']),
  )
})

it('while deleting, the dialog cannot be dismissed', async () => {
  let finish!: () => void
  deleteOnServer.mockReturnValue(
    new Promise<number>((r) => (finish = () => r(1))),
  )
  await openWarning()
  await confirmWithPassword()

  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled(),
  )
  expect(deleteOnServer).toHaveBeenCalledTimes(1)
  expect(await rowIds()).toEqual(expect.arrayContaining(['sent']))

  finish()
  await waitFor(() => expect(dialog()?.title).toBe('Data deleted'))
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
    'Sign in again, then delete your data.',
  ],
  [
    'lost answer',
    () => new AmbiguousDeletionError('lost'),
    'We could not confirm the deletion. Try Delete My Data again.',
  ],
])('%s: keeps the list and says so', async (_, makeError, message) => {
  deleteOnServer.mockRejectedValue(makeError())
  await openWarning()
  await confirmWithPassword()

  await waitFor(() => expect(dialog()?.title).toBe('Could not delete data'))
  expect(dialog()?.message).toBe(message)
  expect(await rowIds()).toEqual(
    expect.arrayContaining(['sent', 'other', 'draft']),
  )
  expect(authProvider.getCurrentUser()).not.toBeNull()
})

it('is blocked while a send is running', async () => {
  jest.spyOn(draft, 'isDraftBusy').mockReturnValue(true)
  await openWarning()

  expect(screen.queryByText('Delete your data?')).toBeNull()
  expect(dialog()?.title).toBe('Could not delete data')
  expect(dialog()?.message).toBe(
    'A Sighting is being sent. Try again after it has finished.',
  )
  expect(deleteOnServer).not.toHaveBeenCalled()
})
