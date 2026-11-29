import { userEvent, render, screen } from '@testing-library/react-native'
import React from 'react'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import AnalyticsConsentScreen from '@/src/features/permissions/screens/analytics-consent/index'
import consentCopy from '@/src/features/permissions/copy/consentDisclosure.json'

const mockRouterReplace = jest.fn()
const mockRouterDismissTo = jest.fn()

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: {
    replace: (...args: unknown[]) => mockRouterReplace(...args),
    dismissTo: (...args: unknown[]) => mockRouterDismissTo(...args),
    push: jest.fn(),
  },
}))

describe('AnalyticsConsentScreen', () => {
  beforeEach(() => {
    useConsentStore.setState({ analyticsAccepted: false })
  })

  it('ticking the checkbox then continuing enables analytics and returns to Home', async () => {
    await render(<AnalyticsConsentScreen />)

    await userEvent.press(
      screen.getByLabelText(
        `${consentCopy.analytics.label}: ${consentCopy.analytics.text}`,
      ),
    )
    await userEvent.press(
      screen.getByLabelText(consentCopy.analytics.continueLabel),
    )

    expect(useConsentStore.getState().analyticsAccepted).toBe(true)
    // Pops back to tabs a resumed step was pushed over (#495).
    expect(mockRouterDismissTo).toHaveBeenCalledWith('/')
    expect(mockRouterReplace).not.toHaveBeenCalled()
  })

  // Pre-ticked boxes are not valid consent (CJEU C-673/17, Planet49).
  it('leaving the checkbox unticked (default) and continuing keeps analytics off and returns to Home', async () => {
    useConsentStore.setState({ analyticsAccepted: true })
    await render(<AnalyticsConsentScreen />)

    await userEvent.press(
      screen.getByLabelText(consentCopy.analytics.continueLabel),
    )

    expect(useConsentStore.getState().analyticsAccepted).toBe(false)
    // Pops back to tabs a resumed step was pushed over (#495).
    expect(mockRouterDismissTo).toHaveBeenCalledWith('/')
    expect(mockRouterReplace).not.toHaveBeenCalled()
  })
})
