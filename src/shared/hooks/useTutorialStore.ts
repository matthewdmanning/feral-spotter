/**
 * shared/hooks/useTutorialStore.ts
 * Persisted Zustand store tracking tutorial completion state.
 * `unseen` auto-fires the tutorial on first annotation entry;
 * `skipped` and `completed` suppress it. Settings has no replay action.
 *
 * The status stays on the device, signed in or not. A choice made while
 * signed in is also owed to that account (#600): features/auth/lib/
 * accountConsent.ts sends it to the account's record and restores it on a
 * new install.
 */

import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { asyncStorage } from '@/src/shared/lib/storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

// ─── Types ────────────────────────────────────────────────────────────────────

export type TutorialStatus = 'unseen' | 'skipped' | 'completed'
/** A status that keeps the Tutorial closed; the only kind an account holds. */
export type SeenTutorialStatus = Exclude<TutorialStatus, 'unseen'>

interface TutorialState {
  annotation_tutorial_status: TutorialStatus
  /** The account the status has not reached yet, if any. */
  owed_to: string | null

  setAnnotationTutorialStatus: (status: TutorialStatus) => void
  /** Apply the account's saved status; a choice made here wins. */
  restoreAnnotationTutorialStatus: (status: SeenTutorialStatus) => void
  /** The account `uid` now holds `status`. */
  acknowledgeTutorialStatus: (uid: string, status: SeenTutorialStatus) => void
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useTutorialStore = create<TutorialState>()(
  persist(
    (set) => ({
      annotation_tutorial_status: 'unseen',
      owed_to: null,

      setAnnotationTutorialStatus: (status) =>
        set({
          annotation_tutorial_status: status,
          owed_to:
            status === 'unseen' ? null : useConsentStore.getState().activeUid,
        }),
      restoreAnnotationTutorialStatus: (status) =>
        set((s) =>
          s.annotation_tutorial_status === 'unseen'
            ? { annotation_tutorial_status: status }
            : {},
        ),
      acknowledgeTutorialStatus: (uid, status) =>
        set((s) =>
          s.owed_to === uid && s.annotation_tutorial_status === status
            ? { owed_to: null }
            : {},
        ),
    }),
    {
      name: 'tutorial-store',
      storage: createJSONStorage(() => asyncStorage),
    },
  ),
)
