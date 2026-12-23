/**
 * hooks/catPass.ts
 * The cat pass: Cat List → Annotate → Cat Form and back. One module owns
 * the routes, push-vs-replace, the "no auto-skip" landing signal and
 * the in-progress cat id (#292's one-owner rule), so screens call intents
 * ("start a pass", "abandon it", "back to Cat List") instead of each
 * knowing the rules.
 *
 * The rules, collected:
 * - Annotate is replaced in when Cat List lands with nothing recorded
 *   (#173), and pushed otherwise.
 * - Ending a pass names its destination, never router.back() (#203): the
 *   first cat's Annotate has no Cat List beneath it after the auto-skip's
 *   replace.
 * - Cancel and Back are the exception (#604): they return to the screen
 *   Annotate covers, whichever it is.
 * - Returning to Cat List pops to the one already on the stack, adding one
 *   only when the auto-skip replaced it away. A replace stacked another Cat
 *   List, with its own draft sync, on every pass.
 * - Abandoning with no cat recorded lands Home: Cat List's auto-skip would
 *   bounce straight back into Annotate.
 * - Removing the last cat lands on Cat List without the auto-skip (#299).
 * - Annotate never opens or stays empty (#503): no photos means no
 *   auto-skip, and removing the last one ends the pass on Cat List.
 * - A cat left unfinished keeps no boxes and no id (#304).
 * - Back out of Cat Form asks first when a cat or an answer would be lost
 *   (useAbandonCatGuard). Exits from here have been settled already, so they
 *   forget the unsaved answers and pass unasked.
 * - Manage Photos keeps an in-progress pass intact when opened from Box
 *   Annotation or Cat Observations, so photos and annotations can be modified
 *   without dropping unsaved work. From Sighting Details it goes on to Annotate
 *   after new photos, else back to Sighting Details headed "Submit Sighting" (#610).
 *
 * Plain functions read the stores fresh, so a confirm handler never acts on
 * a value captured before the user tapped.
 */

import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import {
  forgetUnsavedAnswers,
  useUnsavedCatFormStore,
} from '@/src/features/draft-submission/hooks/useUnsavedCatFormStore'
import { navigationCopy } from '@/src/shared/config/text'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { goHome } from '@/src/shared/lib/navigation'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'

const CAT_LIST = '/submission/create'
const ANNOTATE = '/submission/annotate'
const CAT_FORM = '/submission/cats'
const PHOTOS = '/submission/photos'
// Private to this module: Cat List reads them through useCatListLanding.
const NO_AUTO_SKIP_PARAM = 'noAutoSkip'
const READY_PARAM = 'readyToSubmit'
export type ManagePhotosReturn = 'annotate' | 'cats'
const RETURN_TO_PARAM = 'returnTo'

const recordedCatIds = () =>
  useSubmissionStore.getState().cats.map((cat) => cat.local_id)

// ─── The in-progress cat ─────────────────────────────────────────────────────

/** Clears the in-progress cat, but only if it is the one named. */
export function clearActiveCatIfMatches(catId: string): void {
  const { activeCatId, setActiveCatId } = useActiveCatFlowStore.getState()
  if (activeCatId === catId) setActiveCatId(null)
}

/**
 * Readies Annotate for a new cat's pass: an unfinished pass's cat and boxes
 * are dropped, unless that cat is already recorded. So are unsaved answers.
 */
export function startFreshPass(recorded: string[] = recordedCatIds()): void {
  const { activeCatId, setActiveCatId } = useActiveCatFlowStore.getState()
  if (activeCatId && !recorded.includes(activeCatId)) {
    useBoundingBoxStore.getState().clearForCat(activeCatId)
  }
  setActiveCatId(null)
  forgetUnsavedAnswers()
}

// ─── Intents ─────────────────────────────────────────────────────────────────

/**
 * "Add a Cat" / "Annotate Photos" from Cat List. Refused with no photos to
 * annotate (#503); returns whether Annotate opened.
 */
export function startCatPass(): boolean {
  if (usePhotoStore.getState().photos.length === 0) return false
  startFreshPass()
  router.push(ANNOTATE)
  return true
}

/** Opens Cat Form: for a saved cat to edit, or to describe a new one. */
export function openCatForm(editCatId?: string): void {
  router.push(
    editCatId ? { pathname: CAT_FORM, params: { edit: editCatId } } : CAT_FORM,
  )
}

/** Annotate's Boxing Complete with photo evidence: on to Cat Form. */
export function finishBoxing(): void {
  router.replace(CAT_FORM)
}

/**
 * Leaves a pass without saving its cat: drops the unfinished cat's boxes
 * and id, then lands on Cat List, or Home when no cat is recorded.
 */
export function abandonCatPass(): void {
  startFreshPass()
  if (recordedCatIds().length > 0) router.dismissTo(CAT_LIST)
  else goHome()
}

/**
 * Cancel or Back out of Annotate (#604): drops the unfinished cat's boxes and
 * id, then returns to whatever Annotate covers. Whoever opens Annotate is
 * returned to without naming itself here: Cat List after a push; the screen
 * under the submission flow after the auto-skip's replace.
 */
export function leaveAnnotate(): void {
  startFreshPass()
  if (router.canGoBack()) router.back()
  else goHome()
}

/** Back to Cat List after saving a cat, or from a stale edit link. */
export function returnToCatList(): void {
  router.dismissTo(CAT_LIST)
}

/** Removes a saved cat with its boxes; clears it if it was in progress. */
export function removeCatFromDraft(catId: string): void {
  useBoundingBoxStore.getState().clearForCat(catId)
  useSubmissionStore.getState().removeCat(catId)
  clearActiveCatIfMatches(catId)
}

/** Cat List, without the auto-skip back into Annotate. */
function returnToCatListWithoutAutoSkip(): void {
  router.dismissTo({
    pathname: CAT_LIST,
    params: { [NO_AUTO_SKIP_PARAM]: '1' },
  })
}

/** After removing a cat from Cat Form: Cat List, without the auto-skip. */
export function returnToCatListAfterRemoval(): void {
  forgetUnsavedAnswers()
  returnToCatListWithoutAutoSkip()
}

/**
 * Annotate's last photo was removed (#503). Annotate never shows empty: the
 * pass ends on Cat List, which offers the no-photos choices.
 */
export function leaveEmptyPass(): void {
  startFreshPass()
  returnToCatListWithoutAutoSkip()
}

/**
 * Opens Manage Photos, from any screen. Opening from Box Annotation or Cat
 * Observations pushes Manage Photos on top so the active cat, its boxes, and
 * unsaved form answers stay intact — no destructive prompt.
 */
export function openManagePhotos({
  fromAnnotate = false,
  fromCatForm = false,
}: { fromAnnotate?: boolean; fromCatForm?: boolean } = {}): void {
  if (fromAnnotate) {
    router.push({ pathname: PHOTOS, params: { [RETURN_TO_PARAM]: 'annotate' } })
    return
  }
  if (fromCatForm) {
    router.push({ pathname: PHOTOS, params: { [RETURN_TO_PARAM]: 'cats' } })
    return
  }
  // Keep any in-progress pass or unsaved Cat Form mounted beneath when opened
  // from a popup (e.g. photo limit over the camera or Cat Observations).
  const { activeCatId } = useActiveCatFlowStore.getState()
  if (
    (activeCatId && !recordedCatIds().includes(activeCatId)) ||
    useUnsavedCatFormStore.getState().hasUnsavedAnswers
  ) {
    router.push({ pathname: PHOTOS, params: { [RETURN_TO_PARAM]: 'cats' } })
    return
  }
  startFreshPass()
  router.navigate(PHOTOS)
}

/**
 * Done on Manage Photos. Returning to an in-progress pass preserves its cat
 * and annotations; from Sighting Details, new photos go to Annotate and no
 * new photos returns headed "Submit Sighting".
 */
export function leaveManagePhotos(
  addedPhotos: boolean,
  returnTo?: ManagePhotosReturn,
): void {
  if (returnTo === 'annotate') {
    if (usePhotoStore.getState().photos.length === 0) leaveEmptyPass()
    else router.back()
    return
  }
  if (returnTo === 'cats') {
    if (addedPhotos && usePhotoStore.getState().photos.length > 0) {
      router.replace(ANNOTATE)
    } else router.back()
    return
  }
  if (addedPhotos) {
    returnToCatListWithoutAutoSkip()
    startCatPass()
    return
  }
  router.dismissTo({
    pathname: CAT_LIST,
    params: { [NO_AUTO_SKIP_PARAM]: '1', [READY_PARAM]: '1' },
  })
}

/**
 * Cat List's landing rule (#173, #189, #299). Landing with nothing recorded
 * skips straight into Annotate, once, decided at mount: a live watch would
 * also fire when Reset empties the cats and race its navigation Home.
 * Landing after a removed last cat or an emptied Annotate, or with no
 * photos to annotate, does not skip.
 * Returns whether the skip is in flight, so Cat List renders nothing then.
 */
export function useCatListLanding(): { autoSkipPending: boolean } {
  const params = useLocalSearchParams<{ [NO_AUTO_SKIP_PARAM]?: string }>()
  const noAutoSkip = params[NO_AUTO_SKIP_PARAM] === '1'
  const catCount = useSubmissionStore((state) => state.cats.length)
  // No photos: Annotate would open empty, so Cat List stays (#503).
  const hasPhotos = usePhotoStore((state) => state.photos.length > 0)
  const [autoSkipPending] = useState(
    () => catCount === 0 && !noAutoSkip && hasPhotos,
  )
  useEffect(() => {
    if (!autoSkipPending) return
    startFreshPass([])
    router.replace(ANNOTATE)
  }, [autoSkipPending])
  return { autoSkipPending }
}

/** Cat List's header: "Submit Sighting" after Manage Photos (#610). */
export function catListTitle(params: object | undefined): string {
  const ready = (params as { [READY_PARAM]?: string } | undefined)?.[
    READY_PARAM
  ]
  return ready === '1'
    ? navigationCopy.submitSighting
    : navigationCopy.sightingDetails
}
