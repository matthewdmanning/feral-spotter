/**
 * features/history/hooks/useSpotChooser.ts
 * The map pin press and its Sighting chooser. Only the chosen spot's id is
 * kept; its Sightings are read from the current rows on every render, so a
 * refresh cannot leave the chooser showing old cards.
 */

import { openSighting } from '@/src/features/history/hooks/openSighting'
import {
  spotPress,
  type SightingSpot,
} from '@/src/features/history/lib/history'
import type { SubmissionCacheFile } from '@/src/shared/lib/submissionCache'
import { useCallback, useState } from 'react'

export function useSpotChooser(
  caches: SubmissionCacheFile[],
  spots: SightingSpot[],
  resumableId: string | undefined,
) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const onSpotPress = useCallback(
    (spot: SightingSpot) => {
      const press = spotPress(spot, caches, resumableId)
      if (press.kind === 'choose') setSelectedId(spot.id)
      else if (press.kind === 'open') openSighting(press.route)
    },
    [caches, resumableId],
  )

  const selected = spots.find((spot) => spot.id === selectedId)
  const press = selected ? spotPress(selected, caches, resumableId) : null

  return {
    onSpotPress,
    /** The chooser's cards, or null when it is closed. */
    chooser: press?.kind === 'choose' ? press.caches : null,
    closeChooser: useCallback(() => setSelectedId(null), []),
  }
}
