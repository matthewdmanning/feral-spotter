/**
 * features/draft-submission/hooks/useCatForm.ts
 * Manages the cat observation fields.
 * No API or navigation dependencies. Its only store write reports unsaved
 * answers (useUnsavedCatFormStore).
 */

import { commonCopy, submissionCopy } from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import type { ObservedCat } from '@/src/shared/hooks/useSubmissionStore'
import type {
  CatAge,
  CatColor,
  CatPattern,
  CatSecondColor,
  CatSex,
  EarTipped,
  HairLength,
  HealthLabel,
  Owned,
} from '@/src/shared/types'
import { CAT_ATTRIBUTES } from '@/src/features/draft-submission/lib/attributes'
import { useReportUnsavedCatForm } from '@/src/features/draft-submission/hooks/useUnsavedCatFormStore'
import { useCallback, useState } from 'react'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CatFormValues {
  age: CatAge | undefined
  earTipped: EarTipped | undefined
  owned: Owned | undefined
  pattern: CatPattern | undefined
  hairLength: HairLength | undefined
  color: CatColor | undefined
  secondColor: CatSecondColor | undefined
  sex: CatSex | undefined
  healthLabel: HealthLabel | undefined
}

export interface CatFormActions {
  setField: <K extends keyof CatFormValues>(
    key: K,
    value: CatFormValues[K],
  ) => void
  handleClear: () => void // shows confirmation Alert, then resets
}

const UNSET: CatFormValues = {
  age: undefined,
  earTipped: undefined,
  owned: undefined,
  pattern: undefined,
  hairLength: undefined,
  color: undefined,
  secondColor: undefined,
  sex: undefined,
  healthLabel: undefined,
}

/** The saved cat's values under their form keys, from the attribute table. */
function valuesOf(cat: ObservedCat | undefined): CatFormValues {
  if (!cat) return UNSET
  return Object.fromEntries(
    CAT_ATTRIBUTES.map((a) => [a.key, cat[a.backendKey]]),
  ) as unknown as CatFormValues
}

/** Not one of the attributes: which boxed photo is the Profile Pic. */
export interface CatProfilePic {
  /** Undefined: the first box stands in (lib/submission/profilePhoto.ts). */
  profilePhotoId: string | undefined
  setProfilePhotoId: (photoLocalId: string) => void
}

export type CatForm = CatFormValues &
  CatFormActions &
  CatProfilePic & {
    /** True once an answer or the Profile Pic differs from what was saved. */
    isDirty: boolean
  }

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useCatForm(existingCat?: ObservedCat): CatForm {
  // A fresh cat starts with no category selected (#205) — CAT_DEFAULTS is
  // only the fallback substituted at save time for fields left unset, not an
  // initial selection.
  const [values, setValues] = useState<CatFormValues>(() =>
    valuesOf(existingCat),
  )
  const [saved] = useState(() => ({
    values: valuesOf(existingCat),
    profilePhotoId: existingCat?.profile_photo_local_id,
  }))
  const setField = useCallback(
    <K extends keyof CatFormValues>(key: K, value: CatFormValues[K]) =>
      setValues((prev) =>
        key === 'pattern' && value !== prev.pattern
          ? {
              ...prev,
              pattern: value as CatPattern | undefined,
              // The coat colors belong to the old pattern (#607). An
              // Uncertain pattern answers the color too (#608).
              color: value === 'unknown' ? 'unknown' : undefined,
              secondColor: undefined,
            }
          : { ...prev, [key]: value },
      ),
    [],
  )
  const [profilePhotoId, setProfilePhotoId] = useState<string | undefined>(
    existingCat?.profile_photo_local_id,
  )
  // Clear resets the attributes only — the Profile Pic is a photo
  // choice, not an answer about the cat.
  const handleClear = useCallback(() => {
    showAlert(submissionCopy.cat.clearTitle, submissionCopy.cat.clearMessage, [
      { text: commonCopy.cancel, style: 'cancel' },
      {
        text: commonCopy.clear,
        style: 'destructive',
        onPress: () => setValues(UNSET),
      },
    ])
  }, [])

  const isDirty =
    profilePhotoId !== saved.profilePhotoId ||
    CAT_ATTRIBUTES.some((a) => values[a.key] !== saved.values[a.key])
  useReportUnsavedCatForm(isDirty)

  return {
    ...values,
    isDirty,
    setField,
    handleClear,
    profilePhotoId,
    setProfilePhotoId,
  }
}
