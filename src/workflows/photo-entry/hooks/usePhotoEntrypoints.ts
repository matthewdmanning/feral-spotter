/**
 * workflows/photo-entry/hooks/usePhotoEntrypoints.ts
 * The two photo entrypoints and the single-source rule (ADR 0002
 * amendment): once the draft's pool holds photos from one source, the
 * other source is disabled until the draft is sent or reset, and "add more
 * photos" reopens the source that started it. Home and Submission Details
 * both render from this, so the rule lives once.
 */

import { submissionCopy } from '@/src/shared/config/text'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { useLibraryPhotoPicker } from '@/src/features/library-picker/hooks/useLibraryPhotoPicker'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import {
  RETURN_TO_OPENER,
  RETURN_TO_OPENER_PARAM,
} from '@/src/shared/lib/navigation'
import { router } from 'expo-router'
import { useCallback, useMemo } from 'react'

export interface PhotoEntrypoint {
  disabled: boolean
  open: () => void
}

export interface PhotoEntrypoints {
  camera: PhotoEntrypoint
  library: PhotoEntrypoint
  /** Reopens the source that started this draft. */
  addMore: { label: string; open: () => void }
  /**
   * Same source as addMore, but returns to the screen it was opened from
   * instead of Sighting Details. Cat Observations uses it so its unsaved
   * cat survives the trip (#583).
   */
  addMoreAndReturn: () => void
}

export function usePhotoEntrypoints(): PhotoEntrypoints {
  const source = usePhotoStore((s) => s.source)
  // An emptied pool still reopens the source that started the draft.
  const startedFrom = usePhotoStore((s) => s.source ?? s.last_source)
  const draftReady = useDraftStartupStore((s) => s.phase === 'ready')
  const { pickFromLibrary } = useLibraryPhotoPicker()
  const openCamera = useCallback(() => router.navigate('/camera'), [])
  const openLibrary = useCallback(() => {
    void pickFromLibrary()
  }, [pickFromLibrary])

  const openCameraAndReturn = useCallback(
    () =>
      router.navigate({
        pathname: '/camera',
        params: { [RETURN_TO_OPENER_PARAM]: RETURN_TO_OPENER },
      }),
    [],
  )
  const openLibraryAndReturn = useCallback(() => {
    void pickFromLibrary({ stayOnScreen: true })
  }, [pickFromLibrary])

  return useMemo(
    () => ({
      camera: {
        disabled: draftReady && source === 'library',
        open: openCamera,
      },
      library: {
        disabled: !draftReady || source === 'camera',
        open: openLibrary,
      },
      addMore:
        startedFrom === 'camera'
          ? { label: submissionCopy.create.takeMorePhotos, open: openCamera }
          : {
              label: submissionCopy.create.selectMorePhotos,
              open: openLibrary,
            },
      addMoreAndReturn:
        startedFrom === 'camera' ? openCameraAndReturn : openLibraryAndReturn,
    }),
    [
      draftReady,
      source,
      startedFrom,
      openCamera,
      openLibrary,
      openCameraAndReturn,
      openLibraryAndReturn,
    ],
  )
}
