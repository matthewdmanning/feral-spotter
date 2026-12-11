import { waitFor } from '@testing-library/react-native'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'

const mockSyncEmailSubscription = jest.fn()

jest.mock('@/src/features/permissions/lib/syncEmailSubscription', () => ({
  syncEmailSubscription: (...args: unknown[]) =>
    mockSyncEmailSubscription(...args),
}))

describe('saveEmailOptIn', () => {
  beforeEach(() => {
    mockSyncEmailSubscription.mockReset()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    useConsentStore.setState({
      choicesUid: 'observer',
      emailOptIn: null,
      emailSyncOwed: false,
    })
    useUIStore.setState({ isOnline: true, dialog: null })
  })

  it('serializes interleaved choices so the latest choice is sent last', async () => {
    let resolveSubscribe!: () => void
    mockSyncEmailSubscription.mockImplementationOnce(
      () => new Promise<void>((resolve) => (resolveSubscribe = resolve)),
    )
    mockSyncEmailSubscription.mockResolvedValue(undefined)

    saveEmailOptIn(true)
    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(1),
    )

    saveEmailOptIn(false)
    expect(useConsentStore.getState().emailOptIn).toBe(false)
    expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(1)

    resolveSubscribe()
    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledWith(false, {
        freshToken: false,
      }),
    )
    await waitFor(() =>
      expect(useConsentStore.getState().emailSyncOwed).toBe(false),
    )
  })

  it('retries one online failure and keeps revocation debt after two failures', async () => {
    mockSyncEmailSubscription
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce(undefined)

    saveEmailOptIn(false)
    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(2),
    )
    await waitFor(() =>
      expect(useConsentStore.getState().emailSyncOwed).toBe(false),
    )

    mockSyncEmailSubscription.mockRejectedValue(new Error('offline'))
    saveEmailOptIn(false)
    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(4),
    )
    expect(useConsentStore.getState().emailSyncOwed).toBe(true)
    expect(useUIStore.getState().dialog?.title).toBe(
      'Could not update Email Updates',
    )
    expect(useUIStore.getState().dialog?.message).toBe(
      'Could not update your subscription. Try again.',
    )
  })

  it('does not retry a permanent HTTP 400 and keeps revocation debt', async () => {
    mockSyncEmailSubscription.mockRejectedValue(
      Object.assign(new Error('HTTP 400'), { status: 400 }),
    )

    saveEmailOptIn(false)

    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(1),
    )
    expect(useConsentStore.getState().emailSyncOwed).toBe(true)
    expect(useUIStore.getState().dialog?.title).toBe(
      'Could not update Email Updates',
    )
  })

  it('does not retry while offline and keeps revocation debt with feedback', async () => {
    useUIStore.setState({ isOnline: false })
    mockSyncEmailSubscription.mockRejectedValue(new Error('offline'))

    saveEmailOptIn(false)

    await waitFor(() =>
      expect(mockSyncEmailSubscription).toHaveBeenCalledTimes(1),
    )
    expect(useConsentStore.getState().emailSyncOwed).toBe(true)
    expect(useUIStore.getState().dialog?.title).toBe(
      'Could not update Email Updates',
    )
    expect(useUIStore.getState().dialog?.message).toBe(
      'Could not update your subscription. Try again.',
    )
  })
})
