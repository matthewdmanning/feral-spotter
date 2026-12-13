/**
 * features/auth/hooks/useRegistration.ts
 * The Registration form: its fields, validation, and the account create.
 */

import { useState } from 'react'
import { useAuthAttempt } from '@/src/features/auth/hooks/useAuthAttempt'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import { authCopy } from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { validateRegistration } from '@/src/shared/utils/validation'

export function useRegistration() {
  const { registerWithEmail } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const { busy, attempt } = useAuthAttempt()

  const register = () => {
    const problem = validateRegistration(name, email, password, confirm)
    if (problem) {
      showAlert(problem.title, problem.message)
      return
    }
    void attempt(() => registerWithEmail(email.trim(), password, name.trim()), {
      tag: '[register]',
      title: authCopy.registrationFailedTitle,
      message: authCopy.registrationFailedMessage,
    })
  }

  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    confirm,
    setConfirm,
    busy,
    register,
  }
}
