import {
  isForwardSwipe,
  isNotInPhotoFlick,
} from '@/src/features/annotate/lib/notInPhotoFlick'

/**
 * #603: an upward flick and a forward (right-to-left) swipe are the only
 * swipes that skip the photo. Catches an ordinary pan or pinch, in either
 * orientation, moving on, and a deliberate flick no longer working.
 */

const PORTRAIT = 640
const LANDSCAPE = 200
const WIDTH = 400

const release = {
  translationX: 0,
  translationY: -250,
  velocityX: 0,
  velocityY: -2000,
  canvasWidth: WIDTH,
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

const forward = {
  ...release,
  translationX: -250,
  translationY: 0,
  velocityX: -2000,
  velocityY: 0,
}

it.each([
  ['portrait', forward],
  [
    'landscape, a wider canvas',
    { ...forward, translationX: -260, canvasWidth: 800 },
  ],
])('a long fast forward swipe skips the photo (%s)', (_name, swipe) => {
  expect(isForwardSwipe(swipe)).toBe(true)
  expect(isNotInPhotoFlick(swipe)).toBe(false)
})

it.each([
  ['a quick short nudge', { translationX: -90 }],
  ['a swipe short for a wide canvas', { translationX: -200, canvasWidth: 800 }],
  ['a slow drag', { velocityX: -600 }],
  ['a diagonal pan', { translationY: -180 }],
  ['a left-to-right swipe', { translationX: 250, velocityX: 2000 }],
  ['a swipe while zoomed in', { scale: 2 }],
  ['a pinch that ends zoomed out', { multiTouch: true }],
])('forward: %s keeps the photo', (_name, change) => {
  expect(isForwardSwipe({ ...forward, ...change })).toBe(false)
})
