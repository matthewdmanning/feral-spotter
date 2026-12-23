import { act, renderHook } from '@testing-library/react-native'
import { createMachine } from 'xstate'
import { createTestModel } from '@xstate/graph'
import { router } from 'expo-router'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useAnnotatePass } from '@/src/features/annotate/hooks/useAnnotatePass'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { commonCopy, submissionCopy } from '@/src/shared/config/text'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { boundingBox } from '@/src/test-utils/boxFixtures'
import { pressDialogButton } from '@/src/test-utils/dialog'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

/**
 * Flow: reviewing photos for one cat (#604)
 * The user confirms a box, marks a photo Not in Photo or swipes forward, moves
 * between photos, and finishes the pass without advancing beyond the final
 * photo. A forward swipe marks Not in Photo unless the photo has a box, which
 * it keeps (#603). Cancel leaves the pass from any photo; Back steps back a
 * photo and leaves from the first one. Both warn first when a box or mark
 * would be dropped, and leaving keeps no box and no cat. It catches a user
 * stuck in Box Annotation, a swipe that erases a box, or a box lost without
 * a warning.
 *
 * States:
 * - Photo 1, 2, or 3: current index and annotation evidence are in real stores.
 * - Pass complete: final photo remains selected and boxing can continue.
 * - Warning: the "Remove this cat?" dialog is open; the pass is intact.
 * - Left: the previous screen; no in-progress cat, box or absence mark.
 * Events: confirm box, mark Not in Photo, forward swipe, choose Previous,
 * Back, Cancel, stay, leave, finish boxing.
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

const box = boundingBox()

const navMachine = createMachine({
  id: 'annotateCarouselNav',
  initial: 'photo0',
  states: {
    photo0: {
      on: {
        CONFIRM: 'photo1',
        NOT_IN_PHOTO: 'photo1',
        FORWARD_SWIPE: 'photo1',
        // Back or Cancel with nothing marked, or with something marked.
        BACK: 'left',
        CANCEL_MARKED: 'warningPhoto0',
        BACK_MARKED: 'warningPhoto0',
      },
    },
    photo1: {
      on: {
        CONFIRM: 'photo2',
        NOT_IN_PHOTO: 'photo2',
        FORWARD_SWIPE: 'photo2',
        PREV: 'photo0',
        BACK: 'photo0',
        CANCEL_MARKED: 'warningPhoto1',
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
        CANCEL_MARKED: 'warningPhoto2',
      },
    },
    warningPhoto0: { on: { STAY: 'photo0', LEAVE: 'left' } },
    warningPhoto1: { on: { STAY: 'photo1', LEAVE: 'left' } },
    warningPhoto2: { on: { STAY: 'photo2', LEAVE: 'left' } },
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

  const expectWarning = () => {
    expect(useUIStore.getState().dialog?.title).toBe(
      submissionCopy.cat.removeTitle,
    )
    expect(router.back).not.toHaveBeenCalled()
  }

  const testParams = {
    states: {
      photo0: () => expect(hook.result.current.currentIndex).toBe(0),
      photo1: () => expect(hook.result.current.currentIndex).toBe(1),
      photo2: () => expect(hook.result.current.currentIndex).toBe(2),
      completed: () => {
        expect(hook.result.current.currentIndex).toBe(2)
      },
      warningPhoto0: expectWarning,
      warningPhoto1: expectWarning,
      warningPhoto2: expectWarning,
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
      FORWARD_SWIPE: async () => {
        const photo =
          hook.result.current.photos[hook.result.current.currentIndex]!
        const store = useBoundingBoxStore.getState
        const before = store().getBoxesForPhoto(photo.local_id)
        await act(() => hook.result.current.handleForwardSwipe(photo.local_id))
        const marked = Object.keys(store().absences).some((key) =>
          key.endsWith(`:${photo.local_id}`),
        )
        // A box already there is kept; otherwise the photo is marked.
        expect(store().getBoxesForPhoto(photo.local_id)).toEqual(before)
        expect(marked).toBe(before.length === 0)
      },
      CANCEL_MARKED: async () =>
        await act(() => hook.result.current.handleCancel()),
      BACK_MARKED: async () =>
        await act(() => hook.result.current.handleBack()),
      STAY: async () => await pressDialogButton(commonCopy.cancel),
      LEAVE: async () =>
        await pressDialogButton(submissionCopy.cat.abandonAction),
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
        { type: 'BACK_MARKED' },
        { type: 'LEAVE' },
      ],
    },
    {
      name: 'Cancel on a later photo warns, then leaves with nothing kept',
      events: [
        { type: 'CONFIRM' },
        { type: 'CANCEL_MARKED' },
        { type: 'LEAVE' },
      ],
    },
    {
      name: 'staying keeps the pass, and Cancel warns again',
      events: [
        { type: 'CONFIRM' },
        { type: 'CANCEL_MARKED' },
        { type: 'STAY' },
        { type: 'CANCEL_MARKED' },
        { type: 'LEAVE' },
      ],
    },
    {
      name: 'a forward swipe marks and advances, up to the last photo',
      events: [
        { type: 'FORWARD_SWIPE' },
        { type: 'FORWARD_SWIPE' },
        { type: 'CANCEL_MARKED' },
        { type: 'LEAVE' },
      ],
    },
    {
      name: 'a forward swipe on a boxed photo keeps the box and advances',
      events: [
        { type: 'CONFIRM' },
        { type: 'PREV' },
        { type: 'FORWARD_SWIPE' },
      ],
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

  it('ends the pass on a forward swipe over the last, boxed photo', async () => {
    useActiveCatFlowStore.getState().setActiveCatId('cat-with-box')
    useBoundingBoxStore.getState().addBox('cat-with-box', 'photo-3', box)
    await act(() => hook.result.current.setCurrentIndex(2))

    await act(() => hook.result.current.handleForwardSwipe('photo-3'))

    expect(router.replace).toHaveBeenCalledWith('/submission/cats')
    expect(
      useBoundingBoxStore.getState().getBoxes('cat-with-box', 'photo-3'),
    ).toHaveLength(1)
    expect(useBoundingBoxStore.getState().absences).toEqual({})
  })

  it('completes the pass after boxing evidence exists', async () => {
    useActiveCatFlowStore.getState().setActiveCatId('cat-with-box')
    useBoundingBoxStore.getState().addBox('cat-with-box', 'photo-1', box)

    await act(() => hook.result.current.handleBoxingComplete())

    expect(router.replace).toHaveBeenCalledWith('/submission/cats')
    expect(useActiveCatFlowStore.getState().activeCatId).toBe('cat-with-box')
  })
})
