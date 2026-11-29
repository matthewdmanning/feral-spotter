/**
 * hooks/useSendSignInLink.ts
 * Sign-in's "Email Me a Sign-In Link" (#400): validate the address, send,
 * report. The outcome never says whether an account exists for the address.
 */

import { useRef, useState } from 'react'
import { reportError } from '@/src/shared/analytics/analytics'
import { authCopy, commonCopy, formatCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { maskEmail } from '@/src/shared/utils/maskEmail'
import { authProvider } from '@/src/features/auth/lib'

const LOOKS_LIKE_EMAIL = /^\S+@\S+\.\S+$/

export function useSendSignInLink() {
  const [busy, setBusy] = useState(false)
  // A ref, not `busy`: two taps in one frame both see busy === false.
  const running = useRef(false)

  const send = async (email: string) => {
    const address = email.trim()
    if (!LOOKS_LIKE_EMAIL.test(address)) {
      showError(commonCopy.error, authCopy.validEmailMessage)
      return
    }
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await authProvider.sendSignInLink(address)
      showSuccess(
        authCopy.checkYourEmailTitle,
        formatCopy(authCopy.emailLinkSentMessageTemplate, {
          email: maskEmail(address),
        }),
      )
    } catch (err) {
      reportError('[sign-in] send sign-in link failed:', err)
      showError(authCopy.emailLinkSendFailedTitle, authCopy.retryMessage)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { busy, send }
}
