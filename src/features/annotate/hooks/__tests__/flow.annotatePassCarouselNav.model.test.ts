import { act, renderHook } from '@testing-library/react-native'
import { createMachine } from 'xstate'
import { createTestModel } from '@xstate/graph'
import { router } from 'expo-router'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useAnnotatePass } from '@/src/features/annotate/hooks/useAnnotatePass'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Flow: reviewing photos for one cat (#604)
 * The user confirms a box or marks a photo Not in Photo, moves between photos,
 * and finishes the pass without advancing beyond the final photo. Cancel
 * leaves the pass from any photo; Back steps back a photo and leaves from the
 * first one. Leaving keeps no box and no cat. It catches a user stuck in Box
 * Annotation, or a box surviving a pass they cancelled.
 *
 * States:
 * - Photo 1, 2, or 3: current index and annotation evidence are in real stores.
 * - Pass complete: final photo remains selected and boxing can continue.
 * - Left: the previous screen; no in-progress cat, box or absence mark.
 * Events: confirm box, mark Not in Photo, choose Previous, Back, Cancel,
 * finish boxing.
 */
jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    dismissTo: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
}))

const THREE_PHOTOS = [
  submissionPhoto({ uri: 'a', width: 1, height: 1 }),
  submissionPhoto({ local_id: 'photo-2', uri: 'b', width: 1, height: 1 }),
  submissionPhoto({ local_id: 'photo-3', uri: 'c', width: 1, height: 1 }),
]

const box = {
  lowerLeftX: 0.1,
  lowerLeftY: 0.1,
  upperRightX: 0.5,
  upperRightY: 0.5,
}

const navMachine = createMachine({
  id: 'annotateCarouselNav',
  initial: 'photo0',
  states: {
    photo0: {
      on: {
        CONFIRM: 'photo1',
        NOT_IN_PHOTO: 'photo1',
        BACK: 'left',
        CANCEL: 'left',
      },
    },
    photo1: {
      on: {
        CONFIRM: 'photo2',
        NOT_IN_PHOTO: 'photo2',
        PREV: 'photo0',
        BACK: 'photo0',
        CANCEL: 'left',
      },
    },
    photo2: {
      // Last photo (index 2 of 3) — Confirm/Not in Photo record the result
      // but do not advance past the end.
      on: {
        CONFIRM: 'completed',
        NOT_IN_PHOTO: 'completed',
        PREV: 'photo1',
        BACK: 'photo1',
        CANCEL: 'left',
      },
    },
    completed: {},
    left: {},
  },
})

describe('useAnnotatePass — carousel navigation (model-based test)', () => {
  let hook: Awaited<
    ReturnType<typeof renderHook<ReturnType<typeof useAnnotatePass>, unknown>>
  >

  beforeEach(async () => {
    useActiveCatFlowStore.getState().setActiveCatId(null)
    useBoundingBoxStore.getState().clearAll()
    useSubmissionStore.getState().clearDraft()
    usePhotoStore.setState({
      photos: THREE_PHOTOS,
      source: 'camera',
      submissionId: 'carousel-submission',
    })
    hook = await renderHook(() => useAnnotatePass())
  })

  const model = createTestModel(navMachine)

  const testParams = {
    states: {
      photo0: () => expect(hook.result.current.currentIndex).toBe(0),
      photo1: () => expect(hook.result.current.currentIndex).toBe(1),
      photo2: () => expect(hook.result.current.currentIndex).toBe(2),
      completed: () => {
        expect(hook.result.current.currentIndex).toBe(2)
      },
      left: () => {
        expect(router.back).toHaveBeenCalledTimes(1)
        expect(useActiveCatFlowStore.getState().activeCatId).toBeNull()
        expect(useBoundingBoxStore.getState().boxes).toEqual({})
        expect(useBoundingBoxStore.getState().absences).toEqual({})
        expect(useSubmissionStore.getState().cats).toEqual([])
      },
    },
    events: {
      CONFIRM: async () => {
        const photo =
          hook.result.current.photos[hook.result.current.currentIndex]
        await act(() => hook.result.current.handleConfirmBox(box))
        if (photo) {
          expect(
            useBoundingBoxStore.getState().getBoxesForPhoto(photo.local_id),
          ).not.toHaveLength(0)
        }
      },
      NOT_IN_PHOTO: async () => {
        const photo =
          hook.result.current.photos[hook.result.current.currentIndex]
        await act(() => hook.result.current.handleNotInPhoto())
        if (photo) {
          expect(
            Object.keys(useBoundingBoxStore.getState().absences).some((key) =>
              key.endsWith(`:${photo.local_id}`),
            ),
          ).toBe(true)
        }
      },
      PREV: async () => await act(() => hook.result.current.handlePrevPhoto()),
      BACK: async () => await act(() => hook.result.current.handleBack()),
      CANCEL: async () => await act(() => hook.result.current.handleCancel()),
    },
  }

  const journeys = [
    {
      name: 'not-in-photo advances and completes on the last photo after a confirmed box',
      events: [
        { type: 'CONFIRM' },
        { type: 'NOT_IN_PHOTO' },
        { type: 'NOT_IN_PHOTO' },
      ],
    },
    {
      name: 'confirming on the last photo does not advance past the end',
      events: [{ type: 'CONFIRM' }, { type: 'CONFIRM' }, { type: 'CONFIRM' }],
    },
    {
      name: 'Previous steps back one photo at a time',
      events: [{ type: 'CONFIRM' }, { type: 'CONFIRM' }, { type: 'PREV' }],
    },
    {
      name: 'Previous on the first photo is a no-op',
      events: [{ type: 'PREV' }],
    },
    {
      name: 'Back walks to the first photo, then leaves with nothing kept',
      events: [
        { type: 'CONFIRM' },
        { type: 'NOT_IN_PHOTO' },
        { type: 'BACK' },
        { type: 'BACK' },
        { type: 'BACK' },
      ],
    },
    {
      name: 'Cancel on a later photo leaves with nothing kept',
      events: [{ type: 'CONFIRM' }, { type: 'CANCEL' }],
    },
    {
      name: 'Back on the first photo, before any mark, leaves',
      events: [{ type: 'BACK' }],
    },
  ]

  journeys.forEach(({ name, events }) => {
    it(name, async () => {
      const [path] = model.getPathsFromEvents(events)
      await path.test(testParams)
    })
  })

  it('completes the pass after boxing evidence exists', async () => {
    useActiveCatFlowStore.getState().setActiveCatId('cat-with-box')
    useBoundingBoxStore.getState().addBox('cat-with-box', 'photo-1', box)

    await act(() => hook.result.current.handleBoxingComplete())

    expect(router.replace).toHaveBeenCalledWith('/submission/cats')
    expect(useActiveCatFlowStore.getState().activeCatId).toBe('cat-with-box')
  })
})
