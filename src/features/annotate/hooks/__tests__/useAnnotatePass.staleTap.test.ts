import { act, renderHook } from '@testing-library/react-native'
import { useAnnotatePass } from '@/src/features/annotate/hooks/useAnnotatePass'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }))

const BOX = { lowerLeftX: 0, lowerLeftY: 1, upperRightX: 1, upperRightY: 0 }

// A double tap on Confirm used to box the next photo with the first one's
// frame, while the first photo was still sliding out.
it('ignores a second confirm from the photo the pass has left', async () => {
  usePhotoStore.setState({
    photos: [
      submissionPhoto({ local_id: 'first' }),
      submissionPhoto({ local_id: 'second' }),
    ],
  })
  const { result } = await renderHook(() => useAnnotatePass())

  await act(() => result.current.handleConfirmBox(BOX, 'first'))
  await act(() => result.current.handleConfirmBox(BOX, 'first'))

  const boxes = useBoundingBoxStore.getState()
  expect(boxes.getBoxesForPhoto('first')).toHaveLength(1)
  expect(boxes.getBoxesForPhoto('second')).toEqual([])
})
