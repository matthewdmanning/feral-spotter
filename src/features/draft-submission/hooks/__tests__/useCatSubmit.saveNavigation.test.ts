import { act, renderHook } from '@testing-library/react-native'
import { router } from 'expo-router'
import { useCatSubmit } from '@/src/features/draft-submission/hooks/useCatSubmit'
import type { CatFormValues } from '@/src/features/draft-submission/hooks/useCatForm'
import { useActiveCatFlowStore } from '@/src/features/draft-submission/hooks/useActiveCatFlowStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { boundingBox } from '@/src/test-utils/boxFixtures'
import { observedCat } from '@/src/test-utils/catFixtures'

/**
 * #203: Cat Form Submit must land on Cat List (`/submission/create`), never
 * Camera. The bug was router.back()'s default pop — for the very first cat
 * of a submission, Cat Form was reached via a chain of `replace`s (Cat
 * List's zero-cats auto-skip -> Annotate -> Cat Form), which strips Cat
 * List off the stack entirely, so back() landed on Camera instead.
 */

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
}))
jest.mock('@/src/shared/analytics/analytics', () => ({
  ...jest.requireActual('@/src/shared/analytics/analytics'),
  captureEvent: jest.fn(),
}))

const filledForm: CatFormValues = {
  age: 'adult',
  earTipped: 'yes',
  owned: 'no',
  pattern: 'solid',
  hairLength: 'short',
  color: 'black',
  secondColor: undefined,
  sex: 'male',
  healthLabel: 'good',
}

describe('useCatSubmit — save navigation (#203)', () => {
  beforeEach(() => {
    useSubmissionStore.getState().clearDraft()
    useBoundingBoxStore.getState().clearAll()
    useActiveCatFlowStore.getState().setActiveCatId('active-cat-id')
    const box = boundingBox()
    useBoundingBoxStore.getState().addBox('active-cat-id', 'photo-1', box)
    useBoundingBoxStore.getState().addBox('other-cat', 'photo-2', box)
  })

  it('replaces to Cat List, never a default pop to Camera', async () => {
    const { result } = await renderHook(() =>
      useCatSubmit({ form: filledForm }),
    )

    await act(() => result.current.handleSave())

    expect(useSubmissionStore.getState().cats).toEqual([
      {
        local_id: 'active-cat-id',
        age: 'adult',
        ear_tipped: 'yes',
        owned_domesticated: 'no',
        pattern: 'solid',
        hair_length: 'short',
        color: 'black',
        sex: 'male',
        health_label: 'good',
        photo_local_ids: ['photo-1'],
        photos_reviewed: false,
      },
    ])
    expect(useActiveCatFlowStore.getState().activeCatId).toBeNull()
    expect(router.dismissTo).toHaveBeenCalledWith('/submission/create')
    expect(router.back).not.toHaveBeenCalled()
  })

  // A pass left unfinished before a restart used to keep its boxes after an
  // edit of a saved cat cleared its id.
  it('drops an unfinished pass’s boxes when a saved cat is edited', async () => {
    const existingCat = observedCat({ local_id: 'other-cat' })
    useSubmissionStore.getState().addCat(existingCat)
    const { result } = await renderHook(() =>
      useCatSubmit({ form: filledForm, existingCat }),
    )

    await act(() => result.current.handleSave())

    const boxes = useBoundingBoxStore.getState()
    expect(boxes.getBoxesForCat('active-cat-id')).toEqual([])
    expect(boxes.getBoxesForCat('other-cat')).toHaveLength(1)
  })
})
