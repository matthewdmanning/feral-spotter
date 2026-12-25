import { ConsentChoiceScreen } from '@/src/features/permissions/components/ConsentChoiceScreen'
import { continueConsentChain } from '@/src/shared/consent/consentFlow'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import consentCopy from '@/src/features/permissions/copy/consentDisclosure.json'
import { useEffect, useRef } from 'react'

export default function AnalyticsConsentScreen() {
  const setAnalyticsAccepted = useConsentStore((s) => s.setAnalyticsAccepted)

  // The account's saved choice can land after this step is shown, from a
  // retried or slow read (#599). The step is then answered: move on.
  const isAnswered = useConsentStore((s) => s.analyticsAccepted !== null)
  const answeredHere = useRef(false)
  useEffect(() => {
    if (isAnswered && !answeredHere.current) {
      continueConsentChain('/analytics-consent')
    }
  }, [isAnswered])

  return (
    <ConsentChoiceScreen
      copy={consentCopy.analytics}
      defaultChecked
      onContinue={(checked) => {
        answeredHere.current = true
        setAnalyticsAccepted(checked)
        continueConsentChain('/analytics-consent')
      }}
    />
  )
}
