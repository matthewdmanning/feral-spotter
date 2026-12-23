import { act, render } from '@testing-library/react-native'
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
 * Which pans mark a photo Not in Photo (#603). lib/notInPhotoFlick covers the
 * thresholds; this covers what the gestures feed it.
 */

const onNotInPhoto = jest.fn()

function Frame() {
  const { photoGesture, dotGesture } = useBoundingBoxFrame({
    canvasWidth: 400,
    canvasHeight: 800,
    imgNaturalWidth: 3000,
    imgNaturalHeight: 4000,
    onConfirm: () => {},
    onNotInPhoto,
  })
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

const fling = { translationX: 0, translationY: -500, velocityY: -3000 }

async function flickUp(testId: string, numberOfPointers = 1) {
  await render(<Frame />)
  await act(async () =>
    fireGestureHandler(getByGestureTestId(testId), [
      { state: State.BEGAN },
      { state: State.ACTIVE, ...fling, numberOfPointers },
      { ...fling, numberOfPointers },
      { state: State.END, ...fling },
    ]),
  )
}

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
