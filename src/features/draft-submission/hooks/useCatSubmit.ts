/**
 * features/draft-submission/hooks/useCatSubmit.ts
 * Handles the save action for the cat observation screen. Owns the store
 * mutation and navigation for it — final submission ("Done") moved to
 * Sighting Details (useSubmissionSubmit.ts, #130). Reset, which clears the
 * whole submission, lives on Home (#582).
 *
 * Under the annotate-first flow (ADR 0004), a new cat's id was already
 * minted by useActiveCatFlow when its first box was confirmed — this hook
 * reuses it rather than minting its own, and clears it on save since the
 * cat is no longer "in-progress."
 */

import {
  commonCopy,
  formatCopy,
  formatCount,
  submissionCopy,
} from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { useActiveCatFlow } from '@/src/features/draft-submission/hooks/useActiveCatFlow'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { EVENTS, captureEvent } from '@/src/shared/analytics/analytics'
import type { CatFormValues } from '@/src/features/draft-submission/hooks/useCatForm'
import type { ObservedCat } from '@/src/shared/hooks/useSubmissionStore'
import {
  CAT_ATTRIBUTES,
  appliesTo,
} from '@/src/features/draft-submission/lib/attributes'
import {
  returnToCatList,
  startFreshPass,
} from '@/src/features/draft-submission/hooks/catPass'
import { randomUUID } from 'expo-crypto'
import { useCallback, useRef } from 'react'

const catCopy = submissionCopy.cat

// ─── Missing-field warning (#152) ──────────────────────────────────────────
// "Unknown"/"Unsure" is a real value (docs/agents/domain.md), so this warns
// rather than blocks. Category selectors start unselected and a chosen
// "Unknown"/"Unsure" is a distinct state from never-touched (#205) — the
// warning fires only on fields still `undefined`, not on a deliberate
// Unknown/Unsure/Uncertain pick. Labels come from attributes.ts.

// ─── Types ────────────────────────────────────────────────────────────────────

interface UseCatSubmitParams {
  /** profilePhotoId: the Profile Pic choice, when the caller offers one. */
  form: CatFormValues & { profilePhotoId?: string }
  existingCat?: ObservedCat
}

export interface CatSubmitResult {
  handleSave: () => void
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useCatSubmit({
  form,
  existingCat,
}: UseCatSubmitParams): CatSubmitResult {
  const addCat = useSubmissionStore((s) => s.addCat)
  const updateCat = useSubmissionStore((s) => s.updateCat)
  const { activeCatId } = useActiveCatFlow()
  const getBoxedPhotoIds = useBoundingBoxStore((s) => s.getBoxedPhotoIds)

  // ── Build ObservedCat from current form values ─────────────────────────────
  // photo_local_ids is derived from useBoundingBoxStore, not form input
  // (ADR 0004) — the manual CatPhotoSelector this used to come from is gone.

  const buildCat = useCallback(
    (localId: string): ObservedCat => {
      const boxedPhotoIds = getBoxedPhotoIds(localId)
      const fields = Object.fromEntries(
        CAT_ATTRIBUTES.map((a) => [
          a.backendKey,
          // Written as undefined, not left out: updateCat merges, so an
          // omitted key would keep a stale second color (#607).
          appliesTo(a, form.pattern) ? (form[a.key] ?? a.default) : undefined,
        ]),
      ) as Pick<ObservedCat, (typeof CAT_ATTRIBUTES)[number]['backendKey']>
      return {
        local_id: localId,
        ...fields,
        photo_local_ids: boxedPhotoIds,
        photos_reviewed: existingCat?.photos_reviewed ?? false,
        ...(form.profilePhotoId && {
          profile_photo_local_id: form.profilePhotoId,
        }),
      }
    },
    [form, existingCat, getBoxedPhotoIds],
  )

  // ── Save → warn on unset fields → store + navigate ─────────────────────────

  const committed = useRef(false)
  const handleSave = useCallback(() => {
    // Annotate now runs before Cat Form (ADR 0004) — a new cat's id was
    // already minted there on its first confirmed box; reuse it instead of
    // minting a second one.
    const localId = existingCat?.local_id ?? activeCatId ?? randomUUID()
    const cat = buildCat(localId)

    const commit = () => {
      // Once per Cat Form visit: a second tap before the replace lands
      // would add the cat again under a fresh id (commit clears activeCatId).
      if (committed.current) return
      committed.current = true
      if (existingCat) updateCat(localId, cat)
      else addCat(cat)
      captureEvent(EVENTS.CAT_OBSERVATION_SAVED, {
        is_edit: Boolean(existingCat),
        photo_count: cat.photo_local_ids.length,
        age: cat.age,
        health_label: cat.health_label,
      })

      // No cat is "in-progress" anymore. Editing a saved cat can find an
      // unfinished pass left from before a restart: its boxes go too.
      startFreshPass()
      // Explicit destination, not router.back() (#203): for the very first
      // cat of a submission, Cat Form was reached via a chain of `replace`s
      // (create's zero-cats auto-skip -> annotate -> here), which strips
      // Cat List entirely off the stack — back() landed on Camera instead.
      returnToCatList()
    }

    const unsetFields = CAT_ATTRIBUTES.filter(
      (a) => appliesTo(a, form.pattern) && form[a.key] === undefined,
    ).map((a) => a.label)

    if (unsetFields.length > 0) {
      showAlert(
        formatCount(catCopy.unsetFields, unsetFields.length),
        unsetFields
          .map((field) => formatCopy(catCopy.unsetField, { field }))
          .join('\n'),
        [
          { text: commonCopy.cancel, style: 'cancel' },
          { text: catCopy.saveAnyway, style: 'default', onPress: commit },
        ],
      )
    } else {
      commit()
    }
  }, [buildCat, existingCat, addCat, updateCat, activeCatId, form])

  return { handleSave }
}
