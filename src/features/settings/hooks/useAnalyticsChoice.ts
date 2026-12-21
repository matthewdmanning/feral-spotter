import { useConsentStore } from '@/src/shared/consent/useConsentStore'

/**
 * The account's usage analytics choice. Undecided reads as off. A change
 * applies at once and is recorded.
 */
export function useAnalyticsChoice() {
  const on = useConsentStore((s) => s.analyticsAccepted === true)
  const setOn = useConsentStore((s) => s.setAnalyticsAccepted)
  return { on, setOn }
}
