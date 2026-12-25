/**
 * features/draft-submission/hooks/useAbandonCatGuard.ts
 *
 * Confirms before leaving Cat Observations with a cat still in progress (#304),
 * or with answers that are not saved.
 *
 * Only a Cat Form *save* clears `activeCatId` (useCatSubmit). Backing out of
 * the form left the cat in progress forever, and the next "Add a Cat" then
 * silently resumed it: `handleAddCat` pushes straight to annotate, photos
 * already boxed for the abandoned cat render as located, and the first
 * confirmed box reuses the stale id via `handleBoxConfirmed`'s
 * `activeCatId ?? randomUUID()` — merging the new cat's boxes into the
 * abandoned one.
 *
 * #292 fixed the cross-draft half of this (teardown now clears the id and
 * every box unconditionally, so nothing survives Reset into a new draft).
 * This is the in-draft half ADR-0004's amendment left in scope.
 *
 * Uses Expo Router's `usePreventRemove` rather than intercepting each exit
 * separately: it covers the header back arrow, swipe-back and Android
 * hardware back in a single place. (Expo SDK 58 removed the raw
 * `navigation.addListener('beforeRemove')` event this hook used before.) `BackHandler` alone can't distinguish an
 * edge-swipe from a hardware press — the annotate screen hit exactly that and
 * had to swallow both.
 *
 * Cat Form field state is plain `useState` (useCatForm), so this session's
 * form selections are discarded by unmount on their own — the only durable
 * state to clean up is the boxes and the id. That unmount is also why a saved
 * cat's edits, or a described cat with no boxes, need the second question.
 */

import { commonCopy, submissionCopy } from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { abandonCatPass } from '@/src/features/draft-submission/hooks/catPass'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import {
  forgetUnsavedAnswers,
  useUnsavedCatFormStore,
} from '@/src/features/draft-submission/hooks/useUnsavedCatFormStore'
import { usePreventRemove } from 'expo-router'
import { useEffect, useRef } from 'react'

const catCopy = submissionCopy.cat

/**
 * @param isEditingSavedCat true when the screen was opened to edit an
 * already-recorded cat. Backing out of an edit can lose only the edits, so it
 * must never offer to delete that cat's boxes.
 */
export function useAbandonCatGuard(isEditingSavedCat: boolean): void {
  const activeCatId = useActiveCatFlowStore((s) => s.activeCatId)
  const hasUnsavedAnswers = useUnsavedCatFormStore((s) => s.hasUnsavedAnswers)
  // usePreventRemove returns the disabler its own callback needs; a ref
  // hands it over without reading a variable before it is declared.
  const disablePreventionRef = useRef<() => void>(() => {})

  const disablePrevention = usePreventRemove(
    hasUnsavedAnswers || (!isEditingSavedCat && activeCatId !== null),
    ({ repeat }) => {
      // Read the stores fresh rather than trusting the render that armed the
      // guard: handleSave clears them immediately before navigating away, in
      // the same tick, before a re-render can drop the prevention. Both clear
      // means a save, so let that navigation through.
      const leave = () => {
        disablePreventionRef.current()
        repeat()
      }
      const currentCatId = useActiveCatFlowStore.getState().activeCatId
      if (isEditingSavedCat || !currentCatId) {
        if (!useUnsavedCatFormStore.getState().hasUnsavedAnswers) {
          leave()
          return
        }
        showAlert(catCopy.discardEditsTitle, catCopy.discardEditsMessage, [
          { text: commonCopy.cancel, style: 'cancel' },
          {
            text: catCopy.discardEditsAction,
            style: 'destructive',
            onPress: () => {
              forgetUnsavedAnswers()
              leave()
            },
          },
        ])
        return
      }
      showAlert(catCopy.removeTitle, catCopy.abandonMessage, [
        { text: commonCopy.cancel, style: 'cancel' },
        {
          text: catCopy.abandonAction,
          style: 'destructive',
          onPress: () => {
            disablePreventionRef.current()
            // Drops the unfinished cat's boxes and id, and picks the
            // destination (hooks/catPass.ts).
            abandonCatPass()
          },
        },
      ])
    },
  )
  useEffect(() => {
    disablePreventionRef.current = disablePrevention
  }, [disablePrevention])
}
