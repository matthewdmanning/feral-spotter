/**
 * features/annotate/lib/notInPhotoFlick.ts
 * Whether a released photo pan was a deliberate flick that skips the photo:
 * up (#204) or forward, right to left (#603). The same pan positions the
 * photo under the box, so only a long, fast, mostly straight, one-finger
 * flick counts. Kept free of reanimated imports so Jest can run it (see
 * panClamp.ts).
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
  velocityX: number
  velocityY: number
  canvasWidth: number
  canvasHeight: number
  /** Photo zoom at release */
  scale: number
  /** A second finger touched during the pan (a pinch) */
  multiTouch: boolean
}

// Declared before its callers: worklets are not hoisted.
/** `travel` and `velocity` are positive in the flick's own direction. */
function isFlick(
  travel: number,
  drift: number,
  velocity: number,
  canvasLength: number,
  { scale, multiTouch }: PanRelease,
): boolean {
  'worklet'
  const minDistance = Math.max(
    NOT_IN_PHOTO_SWIPE_MIN_DISTANCE,
    canvasLength * NOT_IN_PHOTO_SWIPE_CANVAS_FRACTION,
  )
  return (
    !multiTouch &&
    scale <= ZOOM_REACTIVE_THRESHOLD &&
    travel >= minDistance &&
    Math.abs(drift) <= travel * NOT_IN_PHOTO_SWIPE_MAX_SIDEWAYS &&
    velocity >= NOT_IN_PHOTO_SWIPE_VELOCITY
  )
}

export function isNotInPhotoFlick(release: PanRelease): boolean {
  'worklet'
  return isFlick(
    -release.translationY,
    release.translationX,
    -release.velocityY,
    release.canvasHeight,
    release,
  )
}

export function isForwardSwipe(release: PanRelease): boolean {
  'worklet'
  return isFlick(
    -release.translationX,
    release.translationY,
    -release.velocityX,
    release.canvasWidth,
    release,
  )
}
