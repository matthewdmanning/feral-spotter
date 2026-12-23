/**
 * features/draft-submission/hooks/useManagePhotos.ts
 * Manage Photos' state (#610): the draft's photos, and leaving the screen,
 * which goes on to Box Annotation only when a photo was added.
 */

import {
  leaveManagePhotos,
  type ManagePhotosReturn,
} from '@/src/features/draft-submission/hooks/catPass'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { firstParam } from '@/src/shared/utils/routeParam'
import { useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'

export function useManagePhotos() {
  const photos = usePhotoStore((s) => s.photos)
  const params = useLocalSearchParams<{ returnTo?: string | string[] }>()
  const rawReturn = firstParam(params.returnTo)
  const returnTo: ManagePhotosReturn | undefined =
    rawReturn === 'annotate' || rawReturn === 'cats' ? rawReturn : undefined
  // The photos on arrival: any other id on Done is a new one.
  const [arrivedWith] = useState(
    () => new Set(usePhotoStore.getState().photos.map((p) => p.local_id)),
  )
  // Once per visit: a second tap would navigate from the next screen.
  const left = useRef(false)
  const done = () => {
    if (left.current) return
    left.current = true
    leaveManagePhotos(
      photos.some((p) => !arrivedWith.has(p.local_id)),
      returnTo,
    )
  }
  return { photos, done }
}
