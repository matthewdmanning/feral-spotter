import { act, renderHook } from '@testing-library/react-native'
import {
  MAX_SCALE,
  MIN_HALF_EXTENT,
} from '@/src/features/annotate/config/boundingBoxFrame'
import { useBoundingBoxFrame } from '@/src/features/annotate/hooks/useBoundingBoxFrame'

it('confirms the minimum crop size available at maximum zoom', async () => {
  const onConfirm = jest.fn()
  const { result } = await renderHook(() =>
    useBoundingBoxFrame({
      canvasWidth: 400,
      canvasHeight: 400,
      imgNaturalWidth: 4000,
      imgNaturalHeight: 4000,
      onConfirm,
    }),
  )

  await act(() => {
    result.current.userScale.value = MAX_SCALE
    result.current.resizeBy('width', -1000)
    result.current.resizeBy('height', -1000)
  })

  expect(result.current.boxHalfWidth.value).toBe(MIN_HALF_EXTENT)
  expect(result.current.boxHalfHeight.value).toBe(MIN_HALF_EXTENT)
  await act(() => result.current.confirmNow())
  expect(onConfirm).toHaveBeenCalledWith({
    lowerLeftX: 0.4875,
    lowerLeftY: 0.5125,
    upperRightX: 0.5125,
    upperRightY: 0.4875,
  })
})
