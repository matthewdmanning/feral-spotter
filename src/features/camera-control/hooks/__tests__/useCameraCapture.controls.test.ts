import { act, renderHook } from '@testing-library/react-native'
import { useCapturedPhotoWorkflow } from '@/src/features/camera-control/hooks/useCapturedPhotoWorkflow'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), navigate: jest.fn() },
  useIsFocused: () => true,
}))
jest.mock('@/src/core/location/liveFix', () => ({
  startLocationCapture: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/hooks/removePhotoFromDraft', () => ({
  removePhotoFromDraft: jest.fn(),
}))
jest.mock('@/src/features/draft-submission/lib/upload/draftUploads', () => ({
  syncPhotoUploads: jest.fn(),
}))
jest.mock('@/src/features/permissions/lib/gallerySavePermission', () => ({
  gallerySavePermission: {
    check: jest.fn(async () => true),
    request: jest.fn(async () => true),
  },
}))
jest.mock('@shopify/flash-list', () => ({ FlashList: 'FlashList' }))
jest.mock('@/src/features/camera-control/components/CameraThumb', () => ({
  CameraThumb: 'CameraThumb',
}))

beforeEach(() => {
  useDraftStartupStore.setState({ phase: 'ready', task: null })
  usePhotoStore.setState({
    ...usePhotoStore.getInitialState(),
    photos: [],
    source: null,
    submissionId: 'test-submission',
  })
})

it('cycles flash mode through auto, on, off, and back to auto', async () => {
  const { result } = await renderHook(() => useCapturedPhotoWorkflow())

  expect(result.current.flashMode).toBe('auto')
  await act(() => result.current.cycleFlash())
  expect(result.current.flashMode).toBe('on')
  await act(() => result.current.cycleFlash())
  expect(result.current.flashMode).toBe('off')
  await act(() => result.current.cycleFlash())
  expect(result.current.flashMode).toBe('auto')
})

it('runs the pre-flip callback before toggling camera position', async () => {
  let positionBeforeFlip: string | undefined
  let readPosition: () => string = () => ''
  const onBeforeFlip = jest.fn(() => {
    positionBeforeFlip = readPosition()
  })
  const { result } = await renderHook(() =>
    useCapturedPhotoWorkflow({ onBeforeFlip }),
  )
  readPosition = () => result.current.position

  await act(() => result.current.flipCamera())
  expect(positionBeforeFlip).toBe('back')
  expect(result.current.position).toBe('front')

  await act(() => result.current.flipCamera())
  expect(positionBeforeFlip).toBe('front')
  expect(result.current.position).toBe('back')
  expect(onBeforeFlip).toHaveBeenCalledTimes(2)
})
