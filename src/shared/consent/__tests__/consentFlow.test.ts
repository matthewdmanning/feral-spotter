import { nextConsentRoute } from '@/src/shared/consent/consentFlow'
import { routeAfterDeviceConsent } from '@/src/features/permissions/lib/deviceConsentRoute'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'

const mutableFeatureFlags = FEATURE_FLAGS as { emailUpdates: boolean }
const originalEmailUpdates = mutableFeatureFlags.emailUpdates

beforeEach(() => {
  mutableFeatureFlags.emailUpdates = true
})
afterEach(() => {
  mutableFeatureFlags.emailUpdates = originalEmailUpdates
})

describe('nextConsentRoute', () => {
  beforeEach(() =>
    useConsentStore.setState({ emailOptIn: null, analyticsAccepted: null }),
  )

  it('starts with the email step for a user who has not chosen', () => {
    expect(nextConsentRoute()).toBe('/email-opt-in')
  })

  it('skips the email step while the email feature is off', () => {
    mutableFeatureFlags.emailUpdates = false
    expect(nextConsentRoute()).toBe('/analytics-consent')
  })

  it.each([true, false])(
    'skips the email step once the user chose %s',
    (emailOptIn) => {
      useConsentStore.setState({ emailOptIn })
      expect(nextConsentRoute()).toBe('/analytics-consent')
    },
  )

  it('goes email → analytics → home', () => {
    expect(nextConsentRoute('/email-opt-in')).toBe('/analytics-consent')
    expect(nextConsentRoute('/analytics-consent')).toBe('/(home-tabs)')
  })
})

describe('nextConsentRoute with the analytics step answered', () => {
  it.each([true, false])('skips the analytics step once chosen %s', (v) => {
    useConsentStore.setState({ emailOptIn: true, analyticsAccepted: v })
    expect(nextConsentRoute()).toBe('/(home-tabs)')
  })
})

// Re-accepting the disclosure after a CONSENT_VERSION bump used to send a
// signed-in user to /sign-in, asking for credentials their session did not
// need.
describe('routeAfterDeviceConsent', () => {
  afterEach(() => useAuthStore.setState({ user: null }))

  it('sends a signed-out user to sign-in', async () => {
    useAuthStore.setState({ user: null })
    expect(await routeAfterDeviceConsent()).toBe('/sign-in')
  })

  it('sends a signed-in user on to their next consent step or home', async () => {
    useAuthStore.setState({ user: { uid: 'u1', displayName: 'Pat' } as never })
    useConsentStore.setState({ emailOptIn: null, analyticsAccepted: null })
    expect(await routeAfterDeviceConsent()).toBe('/email-opt-in')
    useConsentStore.setState({ emailOptIn: false, analyticsAccepted: false })
    expect(await routeAfterDeviceConsent()).toBe('/(home-tabs)')
  })

  it('asks a signed-in account without a name for it first', async () => {
    useConsentStore.setState({ emailOptIn: false, analyticsAccepted: false })
    useAuthStore.setState({ user: { uid: 'u1' } as never })
    expect(await routeAfterDeviceConsent()).toBe('/account-name')
  })
})
