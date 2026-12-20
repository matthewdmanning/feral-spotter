import { waitFor } from '@testing-library/react-native'
import { http, HttpResponse } from 'msw'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { enqueueEmailOptInSync } from '@/src/features/permissions/lib/emailOptInSync'
import * as constants from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { server } from '@/src/test-utils/mswServer'

/**
 * The email choice's sync, against the real request over MSW. The latest
 * choice must be sent last; a failure that may pass is retried once and a
 * permanent one is not; a failed unsubscribe stays owed. Only the person's
 * own tap shows a failure: a background retry (EmailSubscriptionRuntime)
 * must not raise a dialog over whatever screen is open.
 */

const URL = 'https://sync.example/fn'
jest.mock('@/src/shared/config/constants', () => ({
  __esModule: true,
  ...jest.requireActual('@/src/shared/config/constants'),
  EMAIL_SYNC_URL: 'https://sync.example/fn',
}))

let sent: boolean[]
/** Answers each sync with the next status; the last one repeats. */
function answer(...statuses: number[]) {
  server.use(
    http.post(URL, async ({ request }) => {
      sent.push(((await request.json()) as { subscribed: boolean }).subscribed)
      const status = statuses[Math.min(sent.length - 1, statuses.length - 1)]
      return new HttpResponse(null, { status })
    }),
  )
}

const dialog = () => useUIStore.getState().dialog
const owed = () => useConsentStore.getState().emailSyncOwed

beforeEach(async () => {
  sent = []
  jest.spyOn(console, 'error').mockImplementation(() => {})
  await authProvider.signInWithEmail('me@example.com', 'secret')
  useAuthStore.setState({
    user: { uid: 'observer', email: 'me@example.com' },
    isReady: true,
  })
  useConsentStore.setState({
    choicesUid: 'observer',
    emailOptIn: null,
    emailSyncOwed: false,
  })
  useUIStore.setState({ isOnline: true, dialog: null })
})

afterEach(() => authProvider.signOut())

it('serializes interleaved choices so the latest choice is sent last', async () => {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  server.use(
    http.post(URL, async ({ request }) => {
      sent.push(((await request.json()) as { subscribed: boolean }).subscribed)
      if (sent.length === 1) await held
      return new HttpResponse(null, { status: 200 })
    }),
  )

  void saveEmailOptIn(true)
  await waitFor(() => expect(sent).toEqual([true]))
  void saveEmailOptIn(false)
  expect(useConsentStore.getState().emailOptIn).toBe(false)
  release()

  await waitFor(() => expect(owed()).toBe(false))
  expect(sent).toEqual([true, false])
})

it('retries one server failure, then settles', async () => {
  answer(503, 200)

  await saveEmailOptIn(false)

  expect(sent).toEqual([false, false])
  expect(owed()).toBe(false)
  expect(dialog()).toBeNull()
})

it('a failed unsubscribe stays owed and tells the person', async () => {
  answer(503)

  await saveEmailOptIn(false)

  expect(sent).toEqual([false, false])
  expect(owed()).toBe(true)
  expect(dialog()?.title).toBe('Could not update Email Updates')
  expect(dialog()?.message).toBe(
    'Your choice is saved. The app will send it again when it can.',
  )
})

it('a permanent refusal is not retried', async () => {
  answer(400)

  await saveEmailOptIn(false)

  expect(sent).toEqual([false])
  expect(owed()).toBe(true)
})

it('offline, a failure is not retried at once', async () => {
  useUIStore.setState({ isOnline: false })
  answer(503)

  await saveEmailOptIn(false)

  expect(sent).toEqual([false])
  expect(owed()).toBe(true)
})

it('a failed background retry keeps the debt and shows nothing', async () => {
  useConsentStore.setState({ emailOptIn: false, emailSyncOwed: true })
  answer(503)

  const outcome = await enqueueEmailOptInSync(false, 'observer', {
    freshToken: true,
  })

  expect(outcome).toEqual({ failed: true, revocationOwed: true })
  expect(owed()).toBe(true)
  expect(dialog()).toBeNull()
})

it.each([
  [
    'the account has no address yet',
    () => {
      useAuthStore.setState({ user: { uid: 'observer', email: null } })
    },
  ],
  [
    'the build has no sync URL',
    () => {
      jest.replaceProperty(constants, 'EMAIL_SYNC_URL', undefined)
    },
  ],
])('sends nothing and keeps the debt when %s', async (_case, arrange) => {
  arrange()
  answer(204)

  await saveEmailOptIn(true)

  expect(sent).toEqual([])
  expect(owed()).toBe(true)
  expect(dialog()).toBeNull()
})
