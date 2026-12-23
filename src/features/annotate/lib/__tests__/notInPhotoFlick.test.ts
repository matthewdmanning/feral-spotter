import { isNotInPhotoFlick } from '@/src/features/annotate/lib/notInPhotoFlick'

/**
 * #603: the upward flick is the one swipe that changes the photo. Catches an
 * ordinary pan or pinch, in either orientation, marking the photo Not in Photo
 * and moving on, and a deliberate flick no longer working.
 */

const PORTRAIT = 640
const LANDSCAPE = 200

const release = {
  translationX: 0,
  translationY: -250,
  velocityY: -2000,
  canvasHeight: PORTRAIT,
  scale: 1,
  multiTouch: false,
}

it.each([
  ['portrait', release],
  [
    'landscape, a shorter canvas',
    { ...release, translationY: -140, canvasHeight: LANDSCAPE },
  ],
])('a long fast upward flick skips the photo (%s)', (_name, flick) => {
  expect(isNotInPhotoFlick(flick)).toBe(true)
})

it.each([
  ['a quick short nudge to center a cat', { translationY: -90 }],
  [
    'a short flick on a landscape canvas',
    { translationY: -90, canvasHeight: LANDSCAPE },
  ],
  ['a slow drag up the whole photo', { velocityY: -600 }],
  ['a diagonal pan', { translationX: 180 }],
  ['a downward flick', { translationY: 250, velocityY: 2000 }],
  ['a flick while zoomed in', { scale: 2 }],
  ['a pinch that ends zoomed out', { multiTouch: true }],
])('%s keeps the photo', (_name, change) => {
  expect(isNotInPhotoFlick({ ...release, ...change })).toBe(false)
})
