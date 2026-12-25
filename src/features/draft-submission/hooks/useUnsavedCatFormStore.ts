/**
 * features/draft-submission/hooks/useUnsavedCatFormStore.ts
 * Whether the open Cat Form holds answers that are not saved, so that
 * openManagePhotos (from any entry point) and useAbandonCatGuard (on Back)
 * can ask before dropping them. Not persisted: the answers are form state and
 * die with the form.
 */

import { create } from 'zustand'
import { useEffect } from 'react'

interface UnsavedCatFormState {
  hasUnsavedAnswers: boolean
}

export const useUnsavedCatFormStore = create<UnsavedCatFormState>()(() => ({
  hasUnsavedAnswers: false,
}))

/** The answers were saved, or the user agreed to drop them: leave unasked. */
export function forgetUnsavedAnswers(): void {
  useUnsavedCatFormStore.setState({ hasUnsavedAnswers: false })
}

/** For the Cat Form: reports its unsaved answers for as long as it is mounted. */
export function useReportUnsavedCatForm(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) return
    useUnsavedCatFormStore.setState({ hasUnsavedAnswers: true })
    return forgetUnsavedAnswers
  }, [isDirty])
}
