import { render } from '@testing-library/react-native'
import React from 'react'
import { ErrorBoundary } from '@/src/shared/ui/atoms/ErrorBoundary'
import { registerCaptureException } from '@/src/shared/analytics/analytics'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

function Boom(): null {
  throw new Error('kaboom')
}

describe('ErrorBoundary crash reporting', () => {
  const captureExceptionSpy = jest.fn()

  beforeEach(() => {
    captureExceptionSpy.mockClear()
    useConsentStore.setState(useConsentStore.getInitialState())
    useConsentStore.getState().bindChoicesTo('account')
    registerCaptureException(captureExceptionSpy)
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  // The full consent gate is tested with analyticsAllowed(); one denied row
  // proves the boundary goes through it.
  it.each([{ accepted: true, analyticsAccepted: false }])(
    'does not report the crash with consent state %p',
    async ({ accepted, analyticsAccepted }) => {
      if (accepted) useConsentStore.getState().markAccepted()
      useConsentStore.getState().setAnalyticsAccepted(analyticsAccepted)
      await render(
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>,
      )

      expect(captureExceptionSpy).not.toHaveBeenCalled()
    },
  )

  it('reports the crash with the component stack once consent and analytics are accepted', async () => {
    useConsentStore.getState().markAccepted()
    useConsentStore.getState().setAnalyticsAccepted(true)

    await render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )

    expect(captureExceptionSpy).toHaveBeenCalledTimes(1)
    const [error, extra] = captureExceptionSpy.mock.calls[0] as [
      Error,
      { component_stack?: string },
    ]
    expect(error.message).toBe('kaboom')
    expect(extra?.component_stack).toEqual(expect.stringContaining('Boom'))
  })
})
