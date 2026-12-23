/**
 * features/draft-submission/hooks/useUnsavedCatFormStore.ts
 * Whether the open Cat Form holds answers that are not saved, so that
 * openManagePhotos can ask from any entry point. Not persisted: the answers
 * are form state and die with the form.
 */

import { create } from 'zustand'
import { useEffect } from 'react'

interface UnsavedCatFormState {
  hasUnsavedAnswers: boolean
}

export const useUnsavedCatFormStore = create<UnsavedCatFormState>()(() => ({
  hasUnsavedAnswers: false,
}))

/** For the Cat Form: reports its unsaved answers for as long as it is mounted. */
export function useReportUnsavedCatForm(isDirty: boolean): void {
  useEffect(() => {
    if (!isDirty) return
    useUnsavedCatFormStore.setState({ hasUnsavedAnswers: true })
    return () => useUnsavedCatFormStore.setState({ hasUnsavedAnswers: false })
  }, [isDirty])
}
