/**
 * hooks/useAccountName.ts
 * Saves the account profile name the account name step asks for, then
 * continues the first-run chain. The name is trimmed and must not be empty;
 * the field caps its length like Registration's.
 */

import { reportError } from '@/src/shared/analytics/analytics'
import { authProvider } from '@/src/features/auth/lib'
import { authCopy, validationCopy } from '@/src/shared/config/text'
import { continueConsentChain } from '@/src/shared/consent/consentFlow'
import { showAlert, showError } from '@/src/shared/hooks/useUIStore'
import { useRef, useState } from 'react'

export function useAccountName() {
  const [busy, setBusy] = useState(false)
  // A ref, not `busy`: two taps in one frame both see busy === false.
  const running = useRef(false)

  const submitName = async (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) {
      showAlert(
        validationCopy.missingNameTitle,
        validationCopy.missingNameMessage,
      )
      return
    }
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      // The auth store re-publishes the named user, so the gate stops asking.
      await authProvider.setDisplayName(trimmed)
      continueConsentChain()
    } catch (err) {
      reportError('[account-name] save failed:', err)
      showError(authCopy.accountNameFailedTitle, authCopy.retryMessage)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { busy, submitName }
}
