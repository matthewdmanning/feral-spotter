/**
 * features/annotate/hooks/useAnnotatePass.ts
 *
 * Screen-local state for the annotate screen's carousel: which photo is
 * showing, and per-photo removal. Cross-screen cat-discovery state
 * (which cat, per-photo located/pending) lives in useActiveCatFlow instead —
 * this hook is ephemeral and not persisted, unlike that one.
 *
 * Operates on the full photo pool (usePhotoStore), not a per-cat subset —
 * under the annotate-first flow no cat (and therefore no subset) exists yet
 * when a pass starts.
 */

import { useState, useCallback, useRef } from 'react'

import type { ICarouselInstance } from 'react-native-reanimated-carousel'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { confirmRemovePhoto } from '@/src/features/draft-submission/hooks/confirmRemovePhoto'
import { useActiveCatFlow } from '@/src/features/draft-submission/hooks/useActiveCatFlow'
import { leaveAnnotate } from '@/src/features/draft-submission/hooks/catPass'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { commonCopy, submissionCopy } from '@/src/shared/config/text'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { EVENTS, captureEvent } from '@/src/shared/analytics/analytics'
import type { BoundingBox } from '@/src/shared/types/BoundingBox'
import type { SubmissionPhoto } from '@/src/features/draft-submission/hooks/usePhotoStore'
import type { PhotoPassStatus } from '@/src/features/draft-submission/hooks/useActiveCatFlow'

type BoxInput = Omit<BoundingBox, 'id' | 'cat_id' | 'photo_local_id'>

function passHasBox(): boolean {
  const { activeCatId } = useActiveCatFlowStore.getState()
  return (
    activeCatId !== null &&
    useBoundingBoxStore.getState().getBoxesForCat(activeCatId).length > 0
  )
}

/** Whether leaving now would drop a box or Not in Photo mark (#604). */
function passHasMarks(): boolean {
  const { activeCatId } = useActiveCatFlowStore.getState()
  // A saved cat keeps its boxes when the pass is left.
  const saved = useSubmissionStore
    .getState()
    .cats.some((cat) => cat.local_id === activeCatId)
  if (!activeCatId || saved) return false
  const { absences } = useBoundingBoxStore.getState()
  return (
    passHasBox() ||
    Object.keys(absences).some((key) => key.startsWith(`${activeCatId}:`))
  )
}

export interface AnnotatePass {
  photos: SubmissionPhoto[]
  activeCatId: string | null
  getPhotoStatus: (photoId: string) => PhotoPassStatus
  currentIndex: number
  carouselRef: React.RefObject<ICarouselInstance | null>
  // Handlers
  /** `photoId`: the photo marked. Ignored once the pass has moved past it. */
  handleConfirmBox: (box: BoxInput, photoId?: string) => void
  handleNotInPhoto: (photoId?: string) => void
  /**
   * Forward swipe (#603): Not in Photo, except that a box already on the
   * photo is kept and the pass just moves on.
   */
  handleForwardSwipe: (photoId?: string) => void
  handleBoxingComplete: () => void
  clearActiveCat: () => void
  handleAbandonPass: () => void
  handlePrevPhoto: () => void
  /**
   * Leaves the pass from any photo, keeping no cat or box (#604). Asks first
   * when a box or Not in Photo mark would be dropped.
   */
  handleCancel: () => void
  /** Back: the previous photo, or leaves from the first one (#604) */
  handleBack: () => void
  handleRemovePhoto: () => void
  setCurrentIndex: (index: number) => void
}

export function useAnnotatePass(): AnnotatePass {
  const photos = usePhotoStore((s) => s.photos)

  const {
    activeCatId,
    getPhotoStatus,
    handleBoxConfirmed,
    handleNotInPhoto: markNotInPhoto,
    handleBoxingComplete: completeBoxing,
    clearActiveCat,
    handleAbandonPass,
  } = useActiveCatFlow()

  // TODO(Beta): add a popup confirming the user is done annotating before
  // leaving the pass (#282) — shared with the last-photo Confirm/Not-in-Photo
  // paths below, which currently reuse this handler directly.
  // With Not in Photo marks but no box there is no cat to describe, and
  // finishing drops the marks: ask first.
  const handleBoxingComplete = useCallback(() => {
    const complete = () => {
      captureEvent(EVENTS.CAT_BOXING_COMPLETED, {
        photo_count: photos.length,
      })
      completeBoxing()
    }
    if (!passHasMarks() || passHasBox()) {
      complete()
      return
    }
    const { cat } = submissionCopy
    showAlert(cat.noBoxTitle, cat.noBoxMessage, [
      { text: commonCopy.cancel, style: 'cancel' },
      { text: cat.abandonAction, style: 'destructive', onPress: complete },
    ])
  }, [photos.length, completeBoxing])

  // ── Carousel state ────────────────────────────────────────────────────────
  const [currentIndex, setCurrentIndex] = useState(0)
  const carouselRef = useRef<ICarouselInstance>(null)

  // ── Clamp index during render when photo array shrinks ────────────────────
  const [prevPhotosLength, setPrevPhotosLength] = useState(photos.length)
  if (prevPhotosLength !== photos.length) {
    setPrevPhotosLength(photos.length)
    if (photos.length > 0 && currentIndex >= photos.length) {
      setCurrentIndex(photos.length - 1)
    }
  }

  // ── Advance to the next photo; the last one ends the pass ─────────────────
  const advance = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      const next = currentIndex + 1
      carouselRef.current?.scrollTo({ index: next, animated: true })
      setCurrentIndex(next)
    } else {
      handleBoxingComplete()
    }
  }, [currentIndex, photos.length, handleBoxingComplete])

  // ── Confirm a box — persist via the flow hook, advance unless on the last
  //    photo (last photo ends the pass, same as Boxing Complete) ───────────
  // TODO(Beta): silently reusing handleBoxingComplete here gives no feedback
  // that the confirm landed before leaving (#282) — add a popup confirming
  // the user is done annotating. handleNotInPhoto below shares this gap.
  const handleConfirmBox = useCallback(
    (box: BoxInput, photoId?: string) => {
      const photo = photos[currentIndex]
      // A second tap lands on the photo still sliding out.
      if (!photo || (photoId && photoId !== photo.local_id)) return
      handleBoxConfirmed(photo.local_id, box)
      advance()
    },
    [currentIndex, photos, handleBoxConfirmed, advance],
  )

  // ── "Not in this photo" — record explicit absence, advance same as a
  //    confirmed box does (including last-photo -> Boxing Complete) ────────
  const handleNotInPhoto = useCallback(
    (photoId?: string) => {
      const photo = photos[currentIndex]
      if (!photo || (photoId && photoId !== photo.local_id)) return
      markNotInPhoto(photo.local_id)
      advance()
    },
    [currentIndex, photos, markNotInPhoto, advance],
  )

  // ── Forward swipe — Not in Photo, but never over a box already there ──────
  const handleForwardSwipe = useCallback(
    (photoId?: string) => {
      const photo = photos[currentIndex]
      if (!photo || (photoId && photoId !== photo.local_id)) return
      const catId = useActiveCatFlowStore.getState().activeCatId
      const boxed =
        catId &&
        useBoundingBoxStore.getState().getBoxes(catId, photo.local_id).length >
          0
      if (!boxed) markNotInPhoto(photo.local_id)
      advance()
    },
    [currentIndex, photos, markNotInPhoto, advance],
  )

  // ── Prev — go to previous photo ───────────────────────────────────────────
  const handlePrevPhoto = useCallback(() => {
    if (currentIndex === 0) return
    const prev = currentIndex - 1
    carouselRef.current?.scrollTo({ index: prev, animated: true })
    setCurrentIndex(prev)
  }, [currentIndex])

  // ── Cancel / Back — leave the pass (#604) ─────────────────────────────────
  // Once per visit: a second tap on the screen sliding away would pop the
  // one beneath it too. Set only on leaving, so staying keeps Cancel working.
  const left = useRef(false)
  const handleCancel = useCallback(() => {
    if (left.current) return
    const leave = () => {
      if (left.current) return
      left.current = true
      leaveAnnotate()
    }
    if (!passHasMarks()) {
      leave()
      return
    }
    // The app holds one dialog, so a second tap cannot stack another.
    const { cat } = submissionCopy
    showAlert(cat.removeTitle, cat.abandonMessage, [
      { text: commonCopy.cancel, style: 'cancel' },
      { text: cat.abandonAction, style: 'destructive', onPress: leave },
    ])
  }, [])

  const handleBack = useCallback(() => {
    if (currentIndex > 0) handlePrevPhoto()
    else handleCancel()
  }, [currentIndex, handlePrevPhoto, handleCancel])

  // ── Long-press Remove ─────────────────────────────────────────────────────
  const handleRemovePhoto = useCallback(() => {
    const photo = photos[currentIndex]
    if (!photo) return

    confirmRemovePhoto(photo.local_id)
  }, [currentIndex, photos])

  return {
    photos,
    activeCatId,
    getPhotoStatus,
    currentIndex,
    setCurrentIndex,
    carouselRef,
    handleConfirmBox,
    handleNotInPhoto,
    handleForwardSwipe,
    handleBoxingComplete,
    clearActiveCat,
    handleAbandonPass,
    handlePrevPhoto,
    handleCancel,
    handleBack,
    handleRemovePhoto,
  }
}
