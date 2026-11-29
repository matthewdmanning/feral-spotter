import {
  isNameless,
  nextFirstRunRoute,
} from '@/src/features/auth/lib/firstRunRoute'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

// A nameless account cannot join an organization, and Apple returns the name
// only on first authorization: the name step must come before consent steps.
describe('nextFirstRunRoute', () => {
  beforeEach(() =>
    useConsentStore.setState({ emailOptIn: false, analyticsAccepted: null }),
  )
  afterEach(() => useAuthStore.setState({ user: null }))

  it.each([undefined, null, '', '   '])(
    'asks for the name when it is %p',
    (displayName) => {
      const user = { uid: 'u1', email: null, displayName }
      expect(nextFirstRunRoute(user)).toBe('/account-name')
      expect(isNameless(user)).toBe(true)
    },
  )

  it('goes on to the consent steps once the account has a name', () => {
    expect(
      nextFirstRunRoute({ uid: 'u1', email: null, displayName: 'Pat' }),
    ).toBe('/analytics-consent')
  })

  it('reads the signed-in user from the auth store by default', () => {
    useAuthStore.setState({ user: { uid: 'u1', email: null } })
    expect(nextFirstRunRoute()).toBe('/account-name')
  })

  it('never asks a signed-out visitor', () => {
    expect(nextFirstRunRoute(null)).toBe('/analytics-consent')
  })
})
