/**
 * features/annotate/lib/notInPhotoFlick.ts
 * Whether a released photo pan was the deliberate upward flick that marks the
 * photo Not in Photo (#204, #603). The same pan positions the photo under the
 * box, so only a long, fast, mostly straight, one-finger flick counts. Kept
 * free of reanimated imports so Jest can run it (see panClamp.ts).
 */

import {
  NOT_IN_PHOTO_SWIPE_CANVAS_FRACTION,
  NOT_IN_PHOTO_SWIPE_MAX_SIDEWAYS,
  NOT_IN_PHOTO_SWIPE_MIN_DISTANCE,
  NOT_IN_PHOTO_SWIPE_VELOCITY,
  ZOOM_REACTIVE_THRESHOLD,
} from '@/src/features/annotate/config/boundingBoxFrame'

export interface PanRelease {
  translationX: number
  translationY: number
  velocityY: number
  canvasHeight: number
  /** Photo zoom at release */
  scale: number
  /** A second finger touched during the pan (a pinch) */
  multiTouch: boolean
}

export function isNotInPhotoFlick({
  translationX,
  translationY,
  velocityY,
  canvasHeight,
  scale,
  multiTouch,
}: PanRelease): boolean {
  'worklet'
  const minDistance = Math.max(
    NOT_IN_PHOTO_SWIPE_MIN_DISTANCE,
    canvasHeight * NOT_IN_PHOTO_SWIPE_CANVAS_FRACTION,
  )
  return (
    !multiTouch &&
    scale <= ZOOM_REACTIVE_THRESHOLD &&
    translationY <= -minDistance &&
    Math.abs(translationX) <= -translationY * NOT_IN_PHOTO_SWIPE_MAX_SIDEWAYS &&
    velocityY <= -NOT_IN_PHOTO_SWIPE_VELOCITY
  )
}
