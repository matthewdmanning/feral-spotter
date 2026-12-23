import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { View } from 'react-native'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Dropdown } from '@/src/shared/ui/molecules/Dropdown'
import type {
  CatForm as CatFormState,
  CatFormValues,
} from '@/src/features/draft-submission/hooks/useCatForm'
import {
  CAT_ATTRIBUTES,
  COAT_GROUPS,
  UNCERTAIN,
  appliesTo,
} from '@/src/features/draft-submission/lib/attributes'
import { submissionCopy } from '@/src/shared/config/text'
import { styles } from './CatForm.styles'

type Field = keyof CatFormValues

/** Layout only; labels and options come from CAT_ATTRIBUTES. */
const SECTIONS: { title?: string; fields: Field[] }[] = [
  { fields: ['age', 'sex', 'earTipped'] },
  { fields: ['hairLength'] },
  {
    title: submissionCopy.cat.coatHeader,
    fields: ['pattern', 'color', 'secondColor'],
  },
  { fields: ['owned', 'healthLabel'] },
]

const ACCESSIBILITY_LABELS: Partial<Record<Field, string>> = {
  healthLabel: submissionCopy.cat.healthAccessibility,
}

/**
 * The field's choices for this form, or undefined to leave the field out.
 * Color offers only the chosen pattern's coats.
 */
function optionsFor(form: CatFormState, field: Field) {
  const attribute = CAT_ATTRIBUTES.find((a) => a.key === field)
  if (!attribute || !appliesTo(attribute, form.pattern)) return
  if (field !== 'color') return { attribute, options: attribute.options }
  const group = COAT_GROUPS.find((g) => g.value === form.pattern)
  if (!group) return
  return { attribute, options: [...group.children, UNCERTAIN] }
}

interface CatFormProps {
  form: CatFormState
}

export function CatForm({ form }: CatFormProps) {
  return (
    <GlassSurface kind="card" style={styles.card}>
      <View style={styles.inner}>
        {SECTIONS.map(({ title, fields }) => (
          <View key={fields.join()} style={styles.section}>
            {title && (
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            )}
            <View style={styles.row}>
              {fields.map((field) => {
                const shown = optionsFor(form, field)
                if (!shown) return null
                return (
                  <Dropdown<string>
                    key={field}
                    label={shown.attribute.label}
                    options={shown.options}
                    value={form[field]}
                    onChange={(value) =>
                      form.setField(field, value as CatFormValues[Field])
                    }
                    accessibilityLabel={ACCESSIBILITY_LABELS[field]}
                  />
                )
              })}
            </View>
          </View>
        ))}
      </View>
    </GlassSurface>
  )
}
