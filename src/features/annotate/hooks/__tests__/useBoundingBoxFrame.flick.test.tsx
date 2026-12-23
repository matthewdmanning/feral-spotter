import { act, render } from '@testing-library/react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
  State,
} from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import {
  DOT_PAN_TEST_ID,
  PHOTO_PAN_TEST_ID,
  useBoundingBoxFrame,
} from '@/src/features/annotate/hooks/useBoundingBoxFrame'

/**
 * Which pans skip a photo, and as which of the two swipes (#603).
 * lib/notInPhotoFlick covers the thresholds; this covers what the gestures
 * feed it.
 */

const onNotInPhoto = jest.fn()
const onForwardSwipe = jest.fn()

let frame: ReturnType<typeof useBoundingBoxFrame>

function Frame() {
  const result = useBoundingBoxFrame({
    canvasWidth: 400,
    canvasHeight: 800,
    imgNaturalWidth: 3000,
    imgNaturalHeight: 4000,
    onConfirm: () => {},
    onNotInPhoto,
    onForwardSwipe,
  })
  useEffect(() => {
    frame = result
  })
  const { photoGesture, dotGesture } = result
  return (
    <GestureHandlerRootView>
      <GestureDetector gesture={photoGesture}>
        <View />
      </GestureDetector>
      <GestureDetector gesture={dotGesture}>
        <View />
      </GestureDetector>
    </GestureHandlerRootView>
  )
}

const up = {
  translationX: 0,
  translationY: -500,
  velocityX: 0,
  velocityY: -3000,
}
const forward = {
  translationX: -300,
  translationY: 0,
  velocityX: -3000,
  velocityY: 0,
}

async function pan(testId: string, movement: typeof up, numberOfPointers = 1) {
  await render(<Frame />)
  await act(async () =>
    fireGestureHandler(getByGestureTestId(testId), [
      { state: State.BEGAN },
      { state: State.ACTIVE, ...movement, numberOfPointers },
      { ...movement, numberOfPointers },
      { state: State.END, ...movement },
    ]),
  )
}

const flickUp = (testId: string, numberOfPointers?: number) =>
  pan(testId, up, numberOfPointers)

it('takes a one-finger upward flick of the photo', async () => {
  await flickUp(PHOTO_PAN_TEST_ID)
  expect(onNotInPhoto).toHaveBeenCalledTimes(1)
})

it('ignores a flick once a second finger joined', async () => {
  await flickUp(PHOTO_PAN_TEST_ID, 2)
  expect(onNotInPhoto).not.toHaveBeenCalled()
})

it('ignores the same movement starting on the centre dot', async () => {
  await flickUp(DOT_PAN_TEST_ID)
  expect(onNotInPhoto).not.toHaveBeenCalled()
})

it('reports a forward swipe apart from an upward flick', async () => {
  await pan(PHOTO_PAN_TEST_ID, forward)
  expect(onForwardSwipe).toHaveBeenCalledTimes(1)
  expect(onNotInPhoto).not.toHaveBeenCalled()
})

it.each([
  ['left to right', PHOTO_PAN_TEST_ID, { ...forward, translationX: 300 }, 1],
  ['slow', PHOTO_PAN_TEST_ID, { ...forward, velocityX: -500 }, 1],
  ['with a second finger', PHOTO_PAN_TEST_ID, forward, 2],
  ['from the centre dot', DOT_PAN_TEST_ID, forward, 1],
])('ignores a swipe %s', async (_name, testId, movement, pointers) => {
  await pan(testId, movement, pointers)
  expect(onForwardSwipe).not.toHaveBeenCalled()
  expect(onNotInPhoto).not.toHaveBeenCalled()
})

// Failure caught: a kept box no longer under the frame when the user returns,
// so Confirm would save the wrong area.
it.each([
  ['forward swipe', forward],
  ['upward flick', up],
])('puts the photo back after a %s', async (_name, movement) => {
  await pan(PHOTO_PAN_TEST_ID, movement)
  expect(frame.userTranslateX.value).toBe(0)
  expect(frame.userTranslateY.value).toBe(0)
})

it('leaves the photo where a slow drag put it', async () => {
  await pan(PHOTO_PAN_TEST_ID, { ...forward, velocityX: -500 })
  expect(frame.userTranslateX.value).toBeLessThan(0)
})
