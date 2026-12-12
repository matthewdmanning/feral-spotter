import { render } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'
import { AccountConsentRuntime } from '@/src/features/auth/components/AccountConsentRuntime'
import { CHOICES_REFRESH_MS } from '@/src/features/auth/hooks/useAccountConsentSync'
import * as accountConsent from '@/src/features/auth/lib/accountConsent'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

/**
 * Finding: a second device kept sending under an erased analytics id for its
 * whole session, because the account's choices (with the epoch) were read
 * only at sign-in. They are now re-read on every return to the foreground
 * and every CHOICES_REFRESH_MS while in front.
 */

const UID = 'uid-refresh'
let onChange: ((state: AppStateStatus) => void) | undefined

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(accountConsent, 'syncAccountConsent').mockResolvedValue()
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
    onChange = cb as (state: AppStateStatus) => void
    return { remove: jest.fn() } as never
  })
  useAuthStore.setState({
    isReady: true,
    user: { uid: UID, email: 'a@example.test', displayName: 'A' },
  } as never)
  useConsentStore.getState().bindChoicesTo(UID)
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it('re-reads the account choices on return to the foreground and on a timer', async () => {
  const refresh = jest
    .spyOn(accountConsent, 'refreshConsentChoices')
    .mockResolvedValue()
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    configurable: true,
  })
  await render(<AccountConsentRuntime />)
  expect(refresh).not.toHaveBeenCalled()

  onChange?.('active')
  expect(refresh).toHaveBeenCalledWith(UID)

  jest.advanceTimersByTime(CHOICES_REFRESH_MS)
  expect(refresh).toHaveBeenCalledTimes(2)
})

it('does not refresh on the timer while in the background', async () => {
  const refresh = jest
    .spyOn(accountConsent, 'refreshConsentChoices')
    .mockResolvedValue()
  Object.defineProperty(AppState, 'currentState', {
    value: 'background',
    configurable: true,
  })
  await render(<AccountConsentRuntime />)
  jest.advanceTimersByTime(CHOICES_REFRESH_MS)
  expect(refresh).not.toHaveBeenCalled()
})
