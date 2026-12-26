/**
 * features/organizations/membership/hooks/useLeaveChoices.ts
 * Leaving an organization: revoke every share, or keep them with chosen
 * fields. Keeping needs a server review first; any change to the choice
 * drops the review. Leaving the screen cancels a review in flight.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { applySharingConstants } from '@/src/features/organizations/config/sharingFields'
import { randomUUID } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import type { LeaveChoice } from '@/functions/src/organizations/membership/domain'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useOrganizationSharingStore } from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import {
  isRequestCancelled,
  organizationRequest,
} from '@/src/features/organizations/lib/api'
import { organizationCopy } from '@/src/shared/config/text'
import {
  DEFAULT_SHARING,
  type SharingSettings,
} from '@/src/shared/types/Organizations'

interface LeaveReview {
  catalogVersion: string
  epoch: number
  shareCount: number
}

const copy = organizationCopy.leave

export function useLeaveChoices({
  uid,
  organizationId,
  busy,
  onLeave,
}: {
  uid: string
  organizationId: string
  busy: boolean
  onLeave: (choice: LeaveChoice) => Promise<boolean>
}) {
  const [settings, setSettingsState] = useState<SharingSettings>(() => {
    const saved =
      useOrganizationSharingStore.getState().accounts[uid]?.settings ??
      DEFAULT_SHARING
    return applySharingConstants({ ...saved, fields: { ...saved.fields } })
  })
  const [keep, setKeepState] = useState(false)
  const [anonymous, setAnonymousState] = useState(true)
  const [review, setReview] = useState<LeaveReview | null>(null)
  const [choice, setChoice] = useState<LeaveChoice | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const pendingReview = useRef<AbortController | null>(null)
  const email = useAuthStore((s) => s.user?.email ?? null)

  useEffect(() => () => pendingReview.current?.abort(), [])

  /** A review is good only for the address it was made with. */
  const reviewed = !!review && choice?.contactEmail === email

  /** Any change to the choice drops the review. */
  const reset = () => {
    setReview(null)
    setChoice(null)
    setError('')
  }
  const resettingSetter =
    <T>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      reset()
    }

  const requestReview = () => {
    if (pendingReview.current) return
    const controller = new AbortController()
    pendingReview.current = controller
    setLoading(true)
    setError('')
    void organizationRequest<LeaveReview>(
      { action: 'reviewLeaving', organizationId },
      uid,
      { signal: controller.signal },
    )
      .then((result) => {
        setReview(result)
        setChoice({
          mode: 'keep',
          mutationId: randomUUID(),
          ...result,
          settings,
          anonymous,
          contactEmail: email,
        })
      })
      .catch((err) => {
        if (isRequestCancelled(err)) return
        captureHandledError('[useLeaveChoices] review')
        setError(copy.reviewFailed)
      })
      .finally(() => {
        if (pendingReview.current === controller) {
          pendingReview.current = null
          if (!controller.signal.aborted) setLoading(false)
        }
      })
  }

  const leave = () => {
    const submitted = choice ?? {
      mode: 'revoke' as const,
      mutationId: randomUUID(),
    }
    setChoice(submitted)
    void onLeave(submitted).then((success) => {
      if (!success) {
        setError(copy.incomplete)
        setReview(null)
        setChoice(null)
      }
    })
  }

  return {
    email,
    keep,
    setKeep: resettingSetter(setKeepState),
    anonymous,
    setAnonymous: resettingSetter(setAnonymousState),
    settings,
    setSettings: resettingSetter(setSettingsState),
    reviewed,
    shareCount: review?.shareCount ?? 0,
    error,
    loading,
    /** Inputs are locked while a leave or a review runs. */
    disabled: busy || loading,
    canLeave: !busy && !loading && (!keep || reviewed),
    requestReview,
    leave,
  }
}
