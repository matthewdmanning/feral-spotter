import { useState } from 'react'
import { reportError } from '@/src/shared/analytics/analytics'
import { authCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'

/**
 * Settings' Reset Password flow (#400): confirm, send, report. The sign-in
 * method is read for the store's current user, so it follows a sign-in change.
 */
export function usePasswordReset() {
  const user = useAuthStore((s) => s.user)
  const method = user ? authProvider.signInMethod() : null
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const open = () => setConfirming(true)
  const close = () => {
    if (!busy) setConfirming(false)
  }

  const confirm = async () => {
    if (busy) return
    setBusy(true)
    try {
      await authProvider.sendPasswordReset()
      setConfirming(false)
      showSuccess(
        authCopy.checkYourEmailTitle,
        authCopy.resetPasswordSentMessage,
      )
    } catch (err) {
      reportError('[settings] password reset failed:', err)
      setConfirming(false)
      showError(authCopy.resetPasswordFailedTitle, authCopy.retryMessage)
    } finally {
      setBusy(false)
    }
  }

  return {
    method,
    email: user?.email ?? null,
    confirming,
    busy,
    open,
    close,
    confirm,
  }
}
