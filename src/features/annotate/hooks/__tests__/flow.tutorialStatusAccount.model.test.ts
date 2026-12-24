import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, renderHook } from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import { http, HttpResponse } from 'msw'
import { createMachine } from 'xstate'
import { useAnnotationTutorial } from '@/src/features/annotate/hooks/useAnnotationTutorial'
import { authProvider } from '@/src/features/auth/lib'
import {
  cancelConsentRetries,
  flushConsentRecords,
  syncAccountConsent,
} from '@/src/features/auth/lib/accountConsent'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useTutorialStore } from '@/src/shared/hooks/useTutorialStore'
import { server } from '@/src/test-utils/mswServer'

/**
 * Flow: the Tutorial status follows the account (#600)
 * The user skips or finishes the Box Annotation Tutorial, reinstalls the app
 * and signs in again. The Tutorial stays closed. It catches the Tutorial
 * opening again for a returning user, or a status lost because the function
 * was down or not yet deployed when the user chose.
 *
 * States:
 * - First entry: signed in; Box Annotation opens the Tutorial.
 * - Closed: Skip or Finish chosen; the account holds the same status.
 * - Waiting: Tutorial closed on this device; the account does not have it yet.
 * - Reinstalled: empty device storage, signed out.
 * - Signed out: the device keeps the Tutorial closed, as before.
 * Events: Skip, Finish, Skip while the function is down or old, the function
 * answers again, sign out, reinstall, sign in.
 */

const URL = 'https://functions.example.com/consentRecords'

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  CONSENT_RECORDS_URL: 'https://functions.example.com/consentRecords',
}))

let account: { tutorialStatus?: string }
/** The status a POST of the Tutorial status answers with while broken. */
let failWith: number | null

const machine = createMachine({
  id: 'tutorialStatusAccount',
  initial: 'firstEntry',
  states: {
    firstEntry: {
      on: {
        SKIP: 'closed',
        FINISH: 'closed',
        SKIP_WHILE_DOWN: 'waiting',
        SKIP_BEFORE_DEPLOY: 'waiting',
      },
    },
    closed: { on: { SIGN_OUT: 'signedOut', REINSTALL: 'reinstalled' } },
    waiting: { on: { FUNCTION_ANSWERS: 'closed' } },
    signedOut: { on: {} },
    reinstalled: { on: { SIGN_IN: 'closed' } },
  },
})

const uid = () => authProvider.getCurrentUser()!.uid

async function signIn() {
  await authProvider.signInWithEmail('a@example.com', 'password')
  await syncAccountConsent(uid())
  await flushConsentRecords(uid())
}

async function tutorialOpen() {
  const { result, unmount } = await renderHook(() => useAnnotationTutorial())
  const { open } = result.current
  await unmount()
  return open
}

async function choose(action: 'skip' | 'finish') {
  const { result, unmount } = await renderHook(() => useAnnotationTutorial())
  await act(async () => {
    if (action === 'skip') result.current.onSkip(1)
    else result.current.onComplete()
  })
  await unmount()
  await flushConsentRecords(uid())
}

const testParams = {
  states: {
    firstEntry: async () => expect(await tutorialOpen()).toBe(true),
    closed: async () => {
      expect(await tutorialOpen()).toBe(false)
      expect(account.tutorialStatus).toBe(
        useTutorialStore.getState().annotation_tutorial_status,
      )
    },
    waiting: async () => {
      expect(await tutorialOpen()).toBe(false)
      expect(account.tutorialStatus).toBeUndefined()
    },
    signedOut: async () => expect(await tutorialOpen()).toBe(false),
    reinstalled: async () => expect(await tutorialOpen()).toBe(true),
  },
  events: {
    SKIP: async () => await choose('skip'),
    FINISH: async () => await choose('finish'),
    SKIP_WHILE_DOWN: async () => {
      failWith = 503
      await choose('skip')
    },
    // The function deployed before this change refuses the body.
    SKIP_BEFORE_DEPLOY: async () => {
      failWith = 400
      await choose('skip')
    },
    FUNCTION_ANSWERS: async () => {
      failWith = null
      await flushConsentRecords(uid())
    },
    SIGN_OUT: async () => {
      await authProvider.signOut()
      await syncAccountConsent(null)
    },
    REINSTALL: async () => {
      await authProvider.signOut()
      await syncAccountConsent(null)
      await AsyncStorage.clear()
      useTutorialStore.setState(useTutorialStore.getInitialState(), true)
      useConsentStore.setState(useConsentStore.getInitialState(), true)
      useConsentStore.getState().markAccepted()
    },
    SIGN_IN: async () => await signIn(),
  },
}

beforeEach(async () => {
  account = {}
  failWith = null
  server.use(
    http.get(URL, () => HttpResponse.json({ revision: 0, ...account })),
    http.post(URL, async ({ request }) => {
      const body = (await request.json()) as { tutorialStatus?: string }
      if (!body.tutorialStatus) return HttpResponse.json({ revision: 1 })
      if (failWith) return new HttpResponse(null, { status: failWith })
      account.tutorialStatus = body.tutorialStatus
      return new HttpResponse(null, { status: 204 })
    }),
  )
  await authProvider.signOut()
  await syncAccountConsent(null)
  useConsentStore.getState().markAccepted()
  await signIn()
})

afterEach(() => cancelConsentRetries())

const model = createTestModel(machine)

it.each([
  ['Skip survives a reinstall', ['SKIP', 'REINSTALL', 'SIGN_IN']],
  ['Finish survives a reinstall', ['FINISH', 'REINSTALL', 'SIGN_IN']],
  [
    'a choice made while the function is down is sent later',
    ['SKIP_WHILE_DOWN', 'FUNCTION_ANSWERS'],
  ],
  [
    'a choice refused by the old function is kept and sent later',
    ['SKIP_BEFORE_DEPLOY', 'FUNCTION_ANSWERS'],
  ],
  ['signing out keeps the device status', ['FINISH', 'SIGN_OUT']],
])('%s', async (_name, events) => {
  const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
  await path!.test(testParams)
})

it('another account on the device is not sent this account’s status', async () => {
  failWith = 503
  await choose('finish')
  await authProvider.signOut()
  await syncAccountConsent(null)
  failWith = null
  jest
    .spyOn(authProvider, 'getCurrentUser')
    .mockReturnValue({ uid: 'other', email: null, displayName: 'Sam' })
  await syncAccountConsent('other')
  await flushConsentRecords('other')
  expect(account.tutorialStatus).toBeUndefined()
})
