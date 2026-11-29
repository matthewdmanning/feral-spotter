import {
  analyticsDistinctId,
  analyticsDistinctIds,
} from '../analyticsDistinctId'

/**
 * The app derives the same ids. A format drift would make the eraser miss
 * an epoch's person, or the app identify under an id nobody erases.
 */

it('pins the format: the uid for epoch 0, uid~n above it', () => {
  expect(analyticsDistinctId('u1', 0)).toBe('u1')
  expect(analyticsDistinctId('u1', 1)).toBe('u1~1')
  expect(analyticsDistinctId('u1', 12)).toBe('u1~12')
})

it('lists every epoch from 0 through the current one', () => {
  expect(analyticsDistinctIds('u1', 0)).toEqual(['u1'])
  expect(analyticsDistinctIds('u1', 3)).toEqual(['u1', 'u1~1', 'u1~2', 'u1~3'])
})
