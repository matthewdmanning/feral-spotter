import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { setConsent } from '@/src/test-utils/consent'
import {
  PERMISSION_STATUS_BASES,
  PERMISSION_STATUS_DETAILS,
  permissionStatus,
  recordCameraRequest,
} from '@/src/features/permissions/lib/permissionHistory'
import {
  PERMISSION_STATUS_BASES as SERVER_BASES,
  PERMISSION_STATUS_DETAILS as SERVER_DETAILS,
  isPermissionStatus,
} from '@/functions/src/consent/consentRecords'

/**
 * Catches: the app and the consent endpoint disagreeing on the status words,
 * which the server answers with 400 and the client then drops from its queue.
 */
describe('device permission status words', () => {
  it('match the consent endpoint, in both directions', () => {
    expect([...PERMISSION_STATUS_BASES].sort()).toEqual(
      [...SERVER_BASES].sort(),
    )
    expect([...PERMISSION_STATUS_DETAILS].sort()).toEqual(
      [...SERVER_DETAILS].sort(),
    )
  })

  it('build statuses the endpoint accepts, at the longest shape too', () => {
    expect(isPermissionStatus(permissionStatus('authorized'))).toBe(true)
    expect(
      isPermissionStatus(
        permissionStatus('granted', 'full', 'whenInUse', 'askable'),
      ),
    ).toBe(true)
  })

  it('are refused by the endpoint when a word or the shape is unknown', () => {
    expect(isPermissionStatus('maybe')).toBe(false)
    expect(isPermissionStatus('granted:sideways')).toBe(false)
    expect(isPermissionStatus('granted:fine:full:always:askable')).toBe(false)
    expect(isPermissionStatus(undefined)).toBe(false)
  })
})

describe('recordCameraRequest', () => {
  beforeEach(() => {
    setConsent(true)
    useAuthStore.setState({ user: { uid: 'u1' } as never })
    useConsentStore.setState({ activeUid: 'u1', choicesUid: 'u1' })
  })
  afterEach(() => {
    useAuthStore.setState({ user: null })
    useConsentStore.setState(useConsentStore.getInitialState(), true)
  })

  it('queues one request observation with the shared status words', () => {
    recordCameraRequest('u1', true)
    recordCameraRequest('u1', false)
    const records = useConsentStore.getState().devicePermissionRecords.u1
    expect(
      records.map((r) => [r.kind, r.granted, r.observation.source]),
    ).toEqual([
      ['device_camera', true, 'request'],
      ['device_camera', false, 'request'],
    ])
    expect(records.map((r) => r.observation.status)).toEqual([
      'authorized',
      'denied',
    ])
  })

  it('records nothing for a signed-out device', () => {
    recordCameraRequest(null, true)
    expect(useConsentStore.getState().devicePermissionRecords).toEqual({})
  })
})
