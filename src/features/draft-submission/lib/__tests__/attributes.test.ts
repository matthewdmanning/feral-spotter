import { CAT_ATTRIBUTES } from '@/src/features/draft-submission/lib/attributes'

/**
 * CAT_ATTRIBUTES is the single source CAT_DEFAULTS, FIELD_LABELS, the
 * per-field *_OPTIONS exports, and useCatSubmit's buildCat all derive from —
 * pins the derivation itself, since a mistake here silently propagates
 * everywhere (the class of bug #360 was: a value reachable by the type but
 * not by any option).
 */
describe('CAT_ATTRIBUTES', () => {
  it('gives each field a default that is one of its own options', () => {
    for (const attr of CAT_ATTRIBUTES) {
      const optionValues = attr.options.map((o) => o.value)
      // #608: every field offers its default as a choice, so a user can
      // answer it as unknown.
      expect(optionValues).toContain(attr.default)
    }
  })
})
