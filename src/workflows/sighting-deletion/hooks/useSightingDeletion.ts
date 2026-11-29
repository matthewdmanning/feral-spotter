/**
 * workflows/sighting-deletion/hooks/useSightingDeletion.ts
 * The Sighting deletion guard's steps (#537): a warning, re-authentication,
 * the server erasure of the Sightings, then the device forgetting them. The
 * account stays.
 */

import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { authProvider } from '@/src/features/auth/lib'
import {
  isSignInCancelled,
  isWrongPasswordError,
} from '@/src/features/auth/lib/reauthErrors'
import { isDraftBusy } from '@/src/features/draft-submission/lib/draft'
import { sightingDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { reportError } from '@/src/shared/analytics/analytics'
import { authCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { deleteSentSubmissionCaches } from '@/src/shared/lib/submissionCache'
import {
  AmbiguousDeletionError,
  RecentSignInRequiredError,
  deleteSightingsOnServer,
} from '@/src/workflows/sighting-deletion/lib/sightingDeletion'

export type SightingDeletionStep =
  'closed' | 'warning' | 'password' | 'deleting'

export function useSightingDeletion() {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<SightingDeletionStep>('closed')
  const [password, setPassword] = useState('')
  const running = useRef(false)
  const usesPassword = authProvider.signInMethod() === 'password'
  const targetUid = useRef<string | null>(null)

  const close = useCallback(() => {
    targetUid.current = null
    setStep('closed')
    setPassword('')
  }, [])

  const run = useCallback(
    async (typedPassword?: string) => {
      const uid = targetUid.current
      if (running.current) return
      if (!uid || authProvider.getCurrentUser()?.uid !== uid) {
        close()
        return
      }
      // A send started since the warning opened: its Sighting is not yet
      // on the server, so deleting now would leave it behind.
      if (isDraftBusy()) {
        close()
        showError(
          sightingDeletionCopy.failedTitle,
          sightingDeletionCopy.sendRunningMessage,
        )
        return
      }
      running.current = true
      try {
        setStep('deleting')
        try {
          await authProvider.reauthenticate(typedPassword)
          if (authProvider.getCurrentUser()?.uid !== uid) {
            close()
            return
          }
          await deleteSightingsOnServer(uid)
        } catch (error) {
          if (authProvider.getCurrentUser()?.uid !== uid) {
            close()
            return
          }
          if (isSignInCancelled(error)) {
            close()
            return
          }
          // A provider's own failure stays in the provider flow.
          if (usesPassword && isWrongPasswordError(error)) {
            setPassword('')
            setStep('password')
            showError(
              sightingDeletionCopy.failedTitle,
              sightingDeletionCopy.wrongPasswordMessage,
            )
            return
          }
          close()
          if (error instanceof AmbiguousDeletionError) {
            // The Sightings may be gone; the list is kept and re-read.
            await queryClient.invalidateQueries()
            showError(
              sightingDeletionCopy.failedTitle,
              sightingDeletionCopy.unconfirmedMessage,
            )
            return
          }
          reportError('[sightingDeletion] delete', error)
          showError(
            sightingDeletionCopy.failedTitle,
            error instanceof RecentSignInRequiredError
              ? sightingDeletionCopy.recentSignInMessage
              : authCopy.retryMessage,
          )
          return
        }
        // The server erased them; a failed device clear must not read as a
        // failed deletion, and the list re-reads from storage on focus.
        try {
          await deleteSentSubmissionCaches(uid)
        } catch (error) {
          reportError('[sightingDeletion] clear device list', error)
        }
        await queryClient.invalidateQueries()
        close()
        showSuccess(
          sightingDeletionCopy.deletedTitle,
          sightingDeletionCopy.deletedMessage,
        )
      } finally {
        running.current = false
      }
    },
    [close, queryClient, usesPassword],
  )

  const confirmWarning = useCallback(() => {
    if (usesPassword) setStep('password')
    else void run()
  }, [run, usesPassword])

  return {
    step,
    usesPassword,
    password,
    setPassword,
    open: () => {
      const uid = authProvider.getCurrentUser()?.uid ?? null
      if (!uid) return
      if (isDraftBusy()) {
        showError(
          sightingDeletionCopy.failedTitle,
          sightingDeletionCopy.sendRunningMessage,
        )
        return
      }
      targetUid.current = uid
      setStep('warning')
    },
    close,
    confirmWarning,
    submitPassword: () => void run(password),
  }
}
