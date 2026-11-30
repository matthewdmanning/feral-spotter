import { reportError } from '@/src/shared/analytics/analytics'
import { useState } from 'react'
import { authCopy, formatCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { emailAddressProblem } from '@/src/shared/utils/validation'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'

/**
 * Settings' inline email field for an account without an address. The
 * address takes effect after the emailed link.
 *
 * Validation follows the usual form pattern: no error while the user first
 * types; a non-empty invalid value shows one on blur; a submit shows one for
 * any invalid value; once shown, it updates on every keystroke, so it clears
 * the moment the address is valid.
 */
export function useChangeEmail() {
  const user = useAuthStore((s) => s.user)
  // The draft and its error state belong to one account: another account
  // signing in starts from an empty, unvalidated field.
  const [draft, setDraft] = useState({
    uid: null as string | null,
    value: '',
    checked: false,
  })
  const [busy, setBusy] = useState(false)
  // The address the last link went to, so the card can say so instead of
  // showing an empty field. Scoped to its account like the draft.
  const [sent, setSent] = useState<{ uid: string; email: string } | null>(null)
  const sentTo = user && sent?.uid === user.uid ? sent.email : null
  /** Show the field again, e.g. to fix a mistyped address. */
  const clearSent = () => setSent(null)
  const own = user !== null && draft.uid === user.uid
  const newEmail = own ? draft.value : ''
  const checked = own && draft.checked
  const error = checked ? emailAddressProblem(newEmail) : null

  const setNewEmail = (value: string) => {
    if (!user) return
    setDraft({ uid: user.uid, value, checked })
  }

  /** On blur, check a typed value; an untouched empty field stays quiet. */
  const onBlur = () => {
    if (!user || !newEmail.trim()) return
    setDraft({ uid: user.uid, value: newEmail, checked: true })
  }

  /**
   * Send the verification link. Resolves the address it was sent to, or
   * null when the value is invalid (the error shows) or sending failed.
   */
  const submit = async (): Promise<string | null> => {
    if (!user || busy) return null
    const address = newEmail.trim()
    if (emailAddressProblem(address)) {
      setDraft({ uid: user.uid, value: newEmail, checked: true })
      return null
    }
    setBusy(true)
    try {
      await authProvider.changeEmail(address)
      setDraft({ uid: user.uid, value: '', checked: false })
      setSent({ uid: user.uid, email: address })
      showSuccess(
        authCopy.checkYourEmailTitle,
        formatCopy(authCopy.emailChangeSentMessage, { email: address }),
      )
      return address
    } catch (err) {
      reportError('[settings] change email failed:', err)
      const needsSignIn =
        (err as { code?: string }).code === 'auth/requires-recent-login'
      showError(
        authCopy.changeEmailFailedTitle,
        needsSignIn
          ? authCopy.recentSignInRequiredMessage
          : authCopy.retryMessage,
      )
      return null
    } finally {
      setBusy(false)
    }
  }

  return {
    newEmail,
    setNewEmail,
    onBlur,
    error,
    busy,
    submit,
    sentTo,
    clearSent,
  }
}
