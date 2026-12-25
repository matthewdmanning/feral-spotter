import { act, screen, userEvent } from '@testing-library/react-native'
import { createTestModel } from '@xstate/graph'
import { Stack } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { delay, http, HttpResponse } from 'msw'
import { Pressable, Text } from 'react-native'
import { createMachine } from 'xstate'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthAttempt } from '@/src/features/auth/hooks/useAuthAttempt'
import {
  RETRY_DELAYS_MS,
  cancelConsentRetries,
} from '@/src/features/auth/lib/accountConsent'
import consentCopy from '@/src/features/permissions/copy/consentDisclosure.json'
import AnalyticsConsentScreen from '@/src/features/permissions/screens/analytics-consent'
import {
  hasAcceptedAnalytics,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import { server } from '@/src/test-utils/mswServer'

/**
 * Flow: a returning user's analytics choice is restored on sign-in (#599)
 * On a fresh install the user signs in to an account that already answered
 * the usage analytics question. They land on Home without being asked, and
 * analytics follows the saved answer. It catches the question coming back
 * when the consent records function is slow to start or its first answer
 * fails.
 *
 * States:
 * - Sign-in: signed out; no analytics choice on the device.
 * - Signing in: still on Sign-in; the saved choices are being read.
 * - Home: the saved choice is in the store and verified.
 * - Question: the usage analytics step, no answer yet.
 * Events: sign in; the server answers quickly, slowly, not at all the first
 * time, or has nothing saved; the retry lands; the user answers.
 */

const URL = 'https://functions.example.com/consentRecords'
const SLOW_MS = 7_000

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  CONSENT_RECORDS_URL: 'https://functions.example.com/consentRecords',
}))

const saved = { analytics: { granted: true }, revision: 1 }

function serverAnswers(...answers: (() => Response | Promise<Response>)[]) {
  let call = 0
  server.use(
    http.get(URL, () => answers[Math.min(call++, answers.length - 1)]!()),
    http.post(URL, () => HttpResponse.json({ revision: 2 })),
  )
}

const copy = { tag: '[test]', title: 'Failed', message: 'Try again.' }

function SignIn() {
  const { attempt } = useAuthAttempt()
  return (
    <Pressable
      onPress={() =>
        attempt(
          () => authProvider.signInWithEmail('a@example.com', 'password'),
          copy,
        )
      }
    >
      <Text>Sign in</Text>
    </Pressable>
  )
}

const routes = {
  _layout: () => <Stack />,
  '(home-tabs)/index': () => <Text>Home</Text>,
  'sign-in': SignIn,
  'analytics-consent': AnalyticsConsentScreen,
}

const machine = createMachine({
  id: 'restoreAnalyticsChoice',
  initial: 'signIn',
  states: {
    signIn: {
      on: {
        SIGN_IN_SAVED: 'home',
        SIGN_IN_SLOW_SERVER: 'signingIn',
        SIGN_IN_FAILED_READ: 'question',
        SIGN_IN_NOTHING_SAVED: 'question',
      },
    },
    signingIn: { on: { ANSWER_ARRIVES: 'home' } },
    question: { on: { RETRY_LANDS: 'home', CONTINUE: 'home' } },
    home: {},
  },
})

const questionShown = () => screen.queryByText(consentCopy.analytics.title)

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })

async function signIn() {
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTimeAsync })
    .press(screen.getByText('Sign in'))
  await advance(0)
}

const testParams = {
  states: {
    signIn: () => expect(screen.getByText('Sign in')).toBeOnTheScreen(),
    signingIn: () => {
      expect(screen.getByText('Sign in')).toBeOnTheScreen()
      expect(questionShown()).toBeNull()
    },
    question: () => expect(questionShown()).toBeOnTheScreen(),
    home: () => {
      expect(screen.getByText('Home')).toBeOnTheScreen()
      expect(questionShown()).toBeNull()
      expect(hasAcceptedAnalytics()).toBe(true)
    },
  },
  events: {
    SIGN_IN_SAVED: async () => {
      serverAnswers(() => HttpResponse.json(saved))
      await signIn()
    },
    SIGN_IN_SLOW_SERVER: async () => {
      serverAnswers(async () => {
        await delay(SLOW_MS)
        return HttpResponse.json(saved)
      })
      await signIn()
      // Past the old four-second wait, with no answer yet.
      await advance(SLOW_MS - 1_000)
    },
    ANSWER_ARRIVES: async () => await advance(1_000),
    SIGN_IN_FAILED_READ: async () => {
      serverAnswers(
        () => new HttpResponse(null, { status: 503 }),
        () => HttpResponse.json(saved),
      )
      await signIn()
    },
    RETRY_LANDS: async () => await advance(RETRY_DELAYS_MS[0]!),
    SIGN_IN_NOTHING_SAVED: async () => {
      serverAnswers(() => HttpResponse.json({ revision: 0 }))
      await signIn()
    },
    CONTINUE: async () => {
      await userEvent
        .setup({ advanceTimers: jest.advanceTimersByTimeAsync })
        .press(screen.getByText(consentCopy.analytics.continueLabel))
      await advance(0)
    },
  },
}

beforeEach(async () => {
  jest.useFakeTimers({
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
  })
  await authProvider.signOut()
  useConsentStore.setState(useConsentStore.getInitialState(), true)
  useConsentStore.getState().markAccepted()
  await renderRouter(routes, { initialUrl: '/sign-in' })
})

afterEach(async () => {
  // Settle any request a failed step left open: restores are shared per account.
  await advance(SLOW_MS)
  cancelConsentRetries()
  jest.useRealTimers()
})

const model = createTestModel(machine)

it.each([
  ['a saved choice skips the question', ['SIGN_IN_SAVED']],
  [
    'a slow server is waited for, not asked over',
    ['SIGN_IN_SLOW_SERVER', 'ANSWER_ARRIVES'],
  ],
  [
    'a question shown after a failed read closes when the answer lands',
    ['SIGN_IN_FAILED_READ', 'RETRY_LANDS'],
  ],
  [
    'with nothing saved the user is asked once',
    ['SIGN_IN_NOTHING_SAVED', 'CONTINUE'],
  ],
])('%s', async (_name, events) => {
  const [path] = model.getPathsFromEvents(events.map((type) => ({ type })))
  await path!.test(testParams)
})
