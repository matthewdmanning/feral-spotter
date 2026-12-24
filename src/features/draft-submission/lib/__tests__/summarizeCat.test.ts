import type { ObservedCat } from '@/src/shared/hooks/useSubmissionStore'
import {
  describeCat,
  summarizeCat,
} from '@/src/features/draft-submission/lib/attributes'

/**
 * The one-line title of a cat on Submission Details: the first three known
 * fields in a fixed preference order. A pure decision on inputs, so plain
 * cases. The failure worth catching is a skipped field leaving a gap, or an
 * Unknown/Unsure value taking a slot a known field should have had.
 */
const cat = (patch: Partial<ObservedCat> = {}): ObservedCat => ({
  local_id: 'c',
  age: 'unknown',
  ear_tipped: 'unsure',
  owned_domesticated: 'unsure',
  pattern: 'unknown',
  hair_length: 'unknown',
  color: 'unknown',
  sex: 'unknown',
  health_label: 'unknown',
  photo_local_ids: [],
  photos_reviewed: false,
  ...patch,
})

describe('summarizeCat', () => {
  it('takes the first three known fields in preference order', () => {
    expect(
      summarizeCat(
        cat({
          age: 'adult',
          pattern: 'tabby',
          color: 'orange_tabby',
          hair_length: 'short',
          sex: 'female',
          health_label: 'good',
        }),
      ),
    ).toBe('Adult · orange tabby · short hair')
  })

  it('lets the next field take the place of an Unknown or Unsure one', () => {
    expect(
      summarizeCat(
        cat({
          age: 'senior',
          sex: 'male',
          ear_tipped: 'yes',
          health_label: 'poor',
        }),
      ),
    ).toBe('Senior · male · ear tipped')
  })

  it('counts Pattern and Color as one slot, and the coat outranks its group', () => {
    expect(summarizeCat(cat({ color: 'blue', hair_length: 'long' }))).toBe(
      'Blue / gray · long hair',
    )
    expect(summarizeCat(cat({ pattern: 'calico_tortie', sex: 'female' }))).toBe(
      'Calico & tortie · female',
    )
  })

  it('leads a Two-Color coat with its second color (#607)', () => {
    const twoColor = { pattern: 'bicolor', color: 'medium_white' } as const
    expect(summarizeCat(cat({ ...twoColor, second_color: 'black' }))).toBe(
      'Black tuxedo',
    )
    // Saved before the second color existed.
    expect(summarizeCat(cat(twoColor))).toBe('Tuxedo')
  })

  it('lists a second color only for a Two-Color cat (#607)', () => {
    const secondColor = (patch: Partial<ObservedCat>) =>
      describeCat(cat(patch)).find((row) => row.label === 'Second Color')?.value
    expect(secondColor({ pattern: 'bicolor', second_color: 'orange' })).toBe(
      'Orange',
    )
    expect(secondColor({ pattern: 'bicolor' })).toBe('Uncertain')
    expect(secondColor({ pattern: 'solid' })).toBeUndefined()
  })

  it('words a No so it reads alone', () => {
    expect(
      summarizeCat(cat({ ear_tipped: 'no', owned_domesticated: 'no' })),
    ).toBe('Not ear tipped · not domesticated')
  })

  it('says so when nothing is known', () => {
    expect(summarizeCat(cat())).toBe('No details recorded')
  })
})
