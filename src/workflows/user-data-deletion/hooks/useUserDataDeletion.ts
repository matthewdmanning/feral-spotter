/**
 * workflows/user-data-deletion/hooks/useUserDataDeletion.ts
 * The Delete My Data guard's steps (#537): a warning, re-authentication,
 * the server erasure of the Sightings and analytics data, then the device
 * forgetting them. The account stays.
 */

import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { authProvider } from '@/src/features/auth/lib'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { refreshConsentChoices } from '@/src/features/auth/lib/accountConsent'
import {
  isSignInCancelled,
  isWrongPasswordError,
} from '@/src/features/auth/lib/reauthErrors'
import {
  discardDraft,
  hasDraft,
  isDraftBusy,
} from '@/src/features/draft-submission/lib/draft'
import {
  holdSubmittedQueue,
  isSubmittedQueueSending,
  purgeSubmittedQueueOf,
} from '@/src/features/draft-submission/lib/submittedQueue'
import type { UserDataDeletionStep } from '@/src/features/settings/config/deletionSteps'
import { userDataDeletionCopy } from '@/src/features/settings/copy/settingsCopy'
import { reportError } from '@/src/shared/analytics/analytics'
import {
  closePostHogClient,
  forgetPostHogDevice,
  resumePostHogClient,
} from '@/src/shared/analytics/posthogClient'
import { DELETE_USER_DATA_URL } from '@/src/shared/config/constants'
import { authCopy } from '@/src/shared/config/text'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { deleteSubmissionCachesOf } from '@/src/shared/lib/submissionCache'
import { goHome } from '@/src/shared/lib/navigation'
import {
  AmbiguousDeletionError,
  RecentSignInRequiredError,
  deleteUserDataOnServer,
} from '@/src/workflows/user-data-deletion/lib/userDataDeletion'

export function useUserDataDeletion() {
  const queryClient = useQueryClient()
  const signedIn = useAuthStore((s) => s.user !== null)
  const [step, setStep] = useState<UserDataDeletionStep>('closed')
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
      if (isDraftBusy() || isSubmittedQueueSending(uid)) {
        close()
        showError(
          userDataDeletionCopy.failedTitle,
          userDataDeletionCopy.sendRunningMessage,
        )
        return
      }
      running.current = true
      // No queued Sighting is sent while the server erases.
      const resumeSending = holdSubmittedQueue(uid)
      try {
        let analyticsEpoch = 0
        let sent = false
        setStep('deleting')
        try {
          await authProvider.reauthenticate(typedPassword)
          if (authProvider.getCurrentUser()?.uid !== uid) {
            close()
            return
          }
          // Sending stops and unsent events are dropped before the request.
          closePostHogClient()
          sent = true
          analyticsEpoch = await deleteUserDataOnServer(uid)
        } catch (error) {
          if (authProvider.getCurrentUser()?.uid !== uid) {
            close()
            return
          }
          if (sent) {
            // Any failure once the request went out (refused, lost answer,
            // other): the server may have advanced the epoch and erased the
            // old analytics person. Nothing may send under the old id:
            // analytics stays shut until the server's choices (with the
            // epoch) are read again, which reopens it.
            useConsentStore.getState().unverifyChoices(uid)
            void refreshConsentChoices(uid)
          } else {
            resumePostHogClient(uid)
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
              userDataDeletionCopy.failedTitle,
              userDataDeletionCopy.wrongPasswordMessage,
            )
            return
          }
          close()
          if (error instanceof AmbiguousDeletionError) {
            // The outcome is unknown, and the Sightings list reads this device
            // only: nothing here can show what the server did. A retry is safe.
            showError(
              userDataDeletionCopy.failedTitle,
              userDataDeletionCopy.unconfirmedMessage,
            )
            return
          }
          reportError('[userDataDeletion] delete', error)
          showError(
            userDataDeletionCopy.failedTitle,
            error instanceof RecentSignInRequiredError
              ? userDataDeletionCopy.recentSignInMessage
              : authCopy.retryMessage,
          )
          return
        }
        // The server erased the data. A failed device clear must not read
        // as a failed deletion, but the message must say what is left.
        let cleared = true
        let draftDiscarded = false
        // Home only when a draft was open: its screens may sit under this
        // page. With no draft, the user stays where they are.
        let hadDraft = false
        // The erased person's distinct id is never reused: the account's new
        // analytics epoch names a new person for a user who has analytics on.
        forgetPostHogDevice()
        useConsentStore.getState().noteAnalyticsEpoch(uid, analyticsEpoch)
        resumePostHogClient(uid)
        try {
          hadDraft = await hasDraft()
          draftDiscarded = await discardDraft()
          if (!draftDiscarded) {
            cleared = false
            reportError(
              '[userDataDeletion] discard draft',
              new Error('A send was running; the draft was not discarded'),
            )
          }
        } catch (error) {
          cleared = false
          reportError('[userDataDeletion] discard draft', error)
        }
        try {
          await purgeSubmittedQueueOf(uid)
        } catch (error) {
          cleared = false
          reportError('[userDataDeletion] clear upload queue', error)
        }
        try {
          await deleteSubmissionCachesOf(uid)
        } catch (error) {
          cleared = false
          reportError('[userDataDeletion] clear device list', error)
        }
        await queryClient.invalidateQueries()
        close()
        if (draftDiscarded && hadDraft) goHome()
        if (cleared) {
          showSuccess(
            userDataDeletionCopy.deletedTitle,
            userDataDeletionCopy.deletedMessage,
          )
        } else {
          showError(
            userDataDeletionCopy.deletedTitle,
            userDataDeletionCopy.cleanupPendingMessage,
          )
        }
      } finally {
        running.current = false
        resumeSending()
      }
    },
    [close, queryClient, usesPassword],
  )

  const confirmWarning = useCallback(() => {
    const uid = targetUid.current
    if (!uid || authProvider.getCurrentUser()?.uid !== uid) {
      close()
      return
    }
    if (isDraftBusy() || isSubmittedQueueSending(uid)) {
      close()
      showError(
        userDataDeletionCopy.failedTitle,
        userDataDeletionCopy.sendRunningMessage,
      )
      return
    }
    if (usesPassword) setStep('password')
    else void run()
  }, [close, run, usesPassword])

  return {
    // Offered to a signed-in account where its server endpoint is set.
    available: signedIn && !!DELETE_USER_DATA_URL,
    step,
    usesPassword,
    password,
    setPassword,
    open: () => {
      const uid = authProvider.getCurrentUser()?.uid ?? null
      if (!uid) return
      if (isDraftBusy() || isSubmittedQueueSending(uid)) {
        showError(
          userDataDeletionCopy.failedTitle,
          userDataDeletionCopy.sendRunningMessage,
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
