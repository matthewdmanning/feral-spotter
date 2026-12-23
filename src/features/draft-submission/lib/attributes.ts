/**
 * features/draft-submission/lib/attributes.ts
 * Single source of truth for the cat observation fields — the seam between
 * frontend form state (camelCase, CatFormValues) and the persisted shape
 * (snake_case, ObservedCat). CAT_DEFAULTS, FIELD_LABELS, the per-field option
 * lists, and the frontend<->backend key mapping all derive from this table;
 * previously each was declared separately across 6 files and drifted
 * (HairLength admitted an unreachable 'medium' value, #360).
 *
 * "Unknown"/"Unsure" is a real value (docs/agents/domain.md), not a
 * placeholder. Every field offers it as a choice (#608: "Uncertain" where
 * there was none), so the frontend can tell untouched (`undefined`) from a
 * deliberate pick; the persisted layer cannot.
 */
import { submissionCopy } from '@/src/shared/config/text'
import type { CatFormValues } from '@/src/features/draft-submission/hooks/useCatForm'
import type { ObservedCat } from '@/src/shared/hooks/useSubmissionStore'
import type { CatColor, CatPattern, CatSecondColor } from '@/src/shared/types'

export interface AttributeOption<T extends string> {
  value: T
  label: string
}

interface AttributeConfig<
  K extends keyof CatFormValues,
  B extends keyof ObservedCat,
> {
  key: K
  backendKey: B
  label: string
  default: NonNullable<CatFormValues[K]>
  options: AttributeOption<NonNullable<CatFormValues[K]>>[]
  /** Set: the field exists only under this pattern (#607). */
  onlyForPattern?: CatPattern
}

/** The Uncertain answer: the persisted Unknown value (domain.md, #608). */
export const UNCERTAIN = {
  value: 'unknown',
  label: submissionCopy.cat.uncertain,
} as const

/**
 * Coat and color is one two-level choice: a group (stored as `pattern`), then
 * a coat inside it (stored as `color`). The Pattern and Color attributes
 * below derive their options from this table, so it is the only list to edit.
 */
export const COAT_GROUPS: {
  value: Exclude<CatPattern, 'unknown'>
  label: string
  children: AttributeOption<Exclude<CatColor, 'unknown'>>[]
}[] = [
  {
    value: 'tabby',
    label: 'Tabby',
    children: [
      { value: 'mackerel', label: 'Striped Tabby' },
      { value: 'classic', label: 'Swirled Tabby' },
      { value: 'spotted', label: 'Spotted Tabby' },
      { value: 'orange_tabby', label: 'Orange Tabby' },
      { value: 'torbie', label: 'Tabby with Orange Patches' },
    ],
  },
  {
    value: 'solid',
    label: 'Solid',
    children: [
      { value: 'black', label: 'Black' },
      { value: 'blue', label: 'Blue / Gray' },
      { value: 'white', label: 'White' },
    ],
  },
  {
    value: 'bicolor',
    label: 'Two-Color',
    children: [
      { value: 'low_white', label: 'Mitted/Locket' },
      { value: 'medium_white', label: 'Tuxedo' },
      { value: 'high_white', label: 'Harlequin/Van' },
    ],
  },
  {
    value: 'calico_tortie',
    label: 'Calico & Tortie',
    children: [
      { value: 'tortoiseshell', label: 'Tortoiseshell' },
      { value: 'calico', label: 'Calico' },
      { value: 'dilute_tortie_calico', label: 'Dilute Tortie/Calico' },
    ],
  },
  {
    value: 'colorpoint',
    label: 'Siamese-Style',
    children: [
      { value: 'seal_point', label: 'Seal Point' },
      { value: 'lynx_point', label: 'Lynx Point' },
    ],
  },
]

/** Whether a cat of this pattern has this field at all. */
export function appliesTo(
  attribute: { onlyForPattern?: CatPattern },
  pattern: string | undefined,
): boolean {
  return !attribute.onlyForPattern || attribute.onlyForPattern === pattern
}

const [black, blue] = COAT_GROUPS.flatMap((g) =>
  g.value === 'solid' ? g.children : [],
)

// Identity function used only for per-entry literal-type inference — lets
// each entry's `options`/`default` narrow to that field's own type instead
// of widening to a union across all the fields.
function attribute<K extends keyof CatFormValues, B extends keyof ObservedCat>(
  config: AttributeConfig<K, B>,
): AttributeConfig<K, B> {
  return config
}

export const CAT_ATTRIBUTES = [
  attribute({
    key: 'age',
    backendKey: 'age',
    label: 'Age',
    default: 'unknown',
    options: [
      { value: 'kitten', label: 'Kitten' },
      { value: 'juvenile', label: 'Juvenile' },
      { value: 'adult', label: 'Adult' },
      { value: 'senior', label: 'Senior' },
      UNCERTAIN,
    ],
  }),
  attribute({
    key: 'earTipped',
    backendKey: 'ear_tipped',
    label: 'Ear Tipped',
    default: 'unsure',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
      { value: 'unsure', label: 'Unsure' },
    ],
  }),
  attribute({
    key: 'owned',
    backendKey: 'owned_domesticated',
    label: 'Owned / Domesticated',
    default: 'unsure',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
      { value: 'unsure', label: 'Unsure' },
    ],
  }),
  attribute({
    key: 'pattern',
    backendKey: 'pattern',
    label: 'Pattern',
    default: 'unknown',
    options: [
      ...COAT_GROUPS.map(({ value, label }) => ({ value, label })),
      UNCERTAIN,
    ],
  }),
  attribute({
    key: 'hairLength',
    backendKey: 'hair_length',
    label: 'Hair Length',
    default: 'unknown',
    options: [
      { value: 'short', label: 'Short' },
      { value: 'long', label: 'Long' },
      UNCERTAIN,
    ],
  }),
  attribute({
    key: 'color',
    backendKey: 'color',
    label: 'Color',
    default: 'unknown',
    options: [...COAT_GROUPS.flatMap((g) => g.children), UNCERTAIN],
  }),
  attribute({
    key: 'secondColor',
    backendKey: 'second_color',
    label: submissionCopy.cat.secondColor,
    default: 'unknown',
    onlyForPattern: 'bicolor',
    options: [
      black,
      blue,
      { value: 'orange', label: submissionCopy.cat.secondColorOrange },
      { value: 'tabby', label: submissionCopy.cat.secondColorTabby },
      UNCERTAIN,
    ] as AttributeOption<CatSecondColor>[],
  }),
  attribute({
    key: 'sex',
    backendKey: 'sex',
    label: 'Sex',
    default: 'unknown',
    options: [
      { value: 'male', label: 'Male' },
      { value: 'female', label: 'Female' },
      { value: 'unknown', label: 'Unknown' },
    ],
  }),
  attribute({
    key: 'healthLabel',
    backendKey: 'health_label',
    label: 'Health',
    default: 'unknown',
    options: [
      { value: 'poor', label: 'Poor' },
      { value: 'fair', label: 'Fair' },
      { value: 'good', label: 'Good' },
      UNCERTAIN,
    ],
  }),
] as const

type CatAttributesTuple = typeof CAT_ATTRIBUTES

/**
 * The persisted attribute values, as any saved cat carries them — a draft
 * ObservedCat or a history CachedCat (lib/cache/submissionCache.ts).
 */
export type CatAttributeValues = {
  [A in (typeof CAT_ATTRIBUTES)[number] as A['backendKey']]?: string
}

/**
 * Every attribute of a saved cat as label and display value, in form order.
 * A default ("Unknown"/"Unsure") is a real value (docs/agents/domain.md), so
 * it is listed like any other, under its option's label. A value with no
 * matching option is shown by its own name, capitalized. Unavailable values
 * display their defaults. A field the cat's pattern does not have is left out.
 */
export function describeCat(
  cat: CatAttributeValues,
): { label: string; value: string }[] {
  return CAT_ATTRIBUTES.filter((a) => appliesTo(a, cat.pattern)).map(
    ({ label, backendKey, options, default: dflt }) => {
      const raw = (cat[backendKey] as string | undefined) ?? dflt
      const option = (options as readonly AttributeOption<string>[]).find(
        (o) => o.value === raw,
      )
      return {
        label,
        value: option?.label ?? raw.charAt(0).toUpperCase() + raw.slice(1),
      }
    },
  )
}

const SUMMARY_FIELD_COUNT = 3
const NOTHING_TO_SUMMARIZE = 'No details recorded'

/** Unknown and Unsure say nothing about the cat, so a summary skips them. */
const isKnown = (value: string | undefined): value is string =>
  value !== undefined && value !== 'unknown' && value !== 'unsure'

const labelOf = (key: keyof ObservedCat, value: string): string =>
  (
    CAT_ATTRIBUTES.find((a) => a.backendKey === key)?.options as
      readonly AttributeOption<string>[] | undefined
  )
    ?.find((o) => o.value === value)
    ?.label.toLowerCase() ?? value

/**
 * The preference order of the one-line summary on Sighting Details, as
 * phrases that read alone: "Yes" means nothing in a title, "ear tipped" does.
 * Pattern and Color share one slot ("striped tabby"), so a cat with
 * both still has room for two more fields. A field that is Unknown or Unsure gives
 * no phrase and the next field takes its place.
 */
const SUMMARY_PHRASES: ((cat: CatAttributeValues) => string | null)[] = [
  ({ age }) => (isKnown(age) ? labelOf('age', age) : null),
  // The coat names its own group ("Striped Tabby"), so a known coat
  // stands alone and the group is the fallback.
  // A Two-Color cat's second color leads: "black tuxedo".
  ({ color, pattern, second_color }) => {
    const coat = isKnown(color)
      ? labelOf('color', color)
      : isKnown(pattern)
        ? labelOf('pattern', pattern)
        : null
    return coat && pattern === 'bicolor' && isKnown(second_color)
      ? `${labelOf('second_color', second_color)} ${coat}`
      : coat
  },
  ({ hair_length }) =>
    isKnown(hair_length) ? `${labelOf('hair_length', hair_length)} hair` : null,
  ({ sex }) => (isKnown(sex) ? labelOf('sex', sex) : null),
  ({ ear_tipped }) =>
    isKnown(ear_tipped)
      ? ear_tipped === 'yes'
        ? 'ear tipped'
        : 'not ear tipped'
      : null,
  ({ owned_domesticated }) =>
    isKnown(owned_domesticated)
      ? owned_domesticated === 'yes'
        ? 'domesticated'
        : 'not domesticated'
      : null,
  ({ health_label }) =>
    isKnown(health_label)
      ? `${labelOf('health_label', health_label)} health`
      : null,
]

/** The cat's one-line title: its first three known fields, in preference order. */
export function summarizeCat(cat: CatAttributeValues): string {
  const phrases = SUMMARY_PHRASES.map((phrase) => phrase(cat))
    .filter((p): p is string => p !== null)
    .slice(0, SUMMARY_FIELD_COUNT)
  if (!phrases.length) return NOTHING_TO_SUMMARIZE
  const summary = phrases.join(' · ')
  return summary.charAt(0).toUpperCase() + summary.slice(1)
}

export const CAT_DEFAULTS: {
  [A in CatAttributesTuple[number] as A['key']]: A['default']
} = Object.fromEntries(CAT_ATTRIBUTES.map((a) => [a.key, a.default])) as {
  [A in CatAttributesTuple[number] as A['key']]: A['default']
}

export const FIELD_LABELS: Record<keyof typeof CAT_DEFAULTS, string> =
  Object.fromEntries(CAT_ATTRIBUTES.map((a) => [a.key, a.label])) as Record<
    keyof typeof CAT_DEFAULTS,
    string
  >
