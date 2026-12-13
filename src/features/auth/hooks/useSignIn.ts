/**
 * features/auth/hooks/useSignIn.ts
 * The Sign-In screen's actions: email sign-in after a completeness check,
 * and each federated provider. One attempt runs at a time.
 */

import { useState } from 'react'
import { useAuthAttempt } from '@/src/features/auth/hooks/useAuthAttempt'
import type { FederatedProviderId } from '@/src/features/auth/lib/authProviders'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import { authCopy } from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'

export function useSignIn() {
  const { signInWithEmail, signInWithProvider } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, attempt } = useAuthAttempt()

  const signInWithEmailForm = () => {
    if (!email.trim() || !password) {
      showAlert(authCopy.missingDetailsTitle, authCopy.missingDetailsMessage)
      return
    }
    void attempt(() => signInWithEmail(email.trim(), password), {
      tag: '[sign-in] email',
      title: authCopy.signInFailedTitle,
      message: authCopy.emailSignInFailedMessage,
    })
  }

  const signInWith = (providerId: FederatedProviderId) =>
    void attempt(() => signInWithProvider(providerId), {
      tag: `[sign-in] ${providerId}`,
      title: authCopy.signInFailedTitle,
      message: authCopy.providerSignInFailedMessage,
    })

  return {
    email,
    setEmail,
    password,
    setPassword,
    busy,
    signInWithEmail: signInWithEmailForm,
    signInWith,
  }
}
