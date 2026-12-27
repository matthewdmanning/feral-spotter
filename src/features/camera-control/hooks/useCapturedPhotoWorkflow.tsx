/**
 * The application workflow around a capture, shared by both capture backends.
 *
 * Per the camera seam contract, the native view owns the camera session and
 * this layer owns the application workflow: screen chrome state, captured
 * photo state, the upload and gallery-save flow, and navigation. Neither
 * capture hook should hold its own copy of any of it — the copies had already
 * drifted, which is how the duplicate device-ready telemetry got in.
 *
 * runCapture owns what "taking a photo" means for both backends: the photo
 * limit, the taking-photo flag, the flash, the failure event and the gallery
 * flush. Each backend passes only its capture call and its failure fields.
 * Success and device-ready telemetry stay per backend: their property sets
 * differ.
 */

import type { PostHogEventProperties } from '@posthog/core'
import { cameraCopy, formatCopy } from '@/src/shared/config/text'
import { CameraThumb } from '@/src/features/camera-control/components/CameraThumb'
import {
  usePhotoStore,
  isAtPhotoLimit,
  photoSlotsLeft,
} from '@/src/features/draft-submission/hooks/usePhotoStore'
import { showPhotoLimitReached } from '@/src/features/draft-submission/hooks/showPhotoLimitReached'
import {
  captureEvent,
  EVENTS,
  reportError,
} from '@/src/shared/analytics/analytics'
import { startCameraLiveFix } from '@/src/features/camera-control/hooks/startCameraLiveFix'
import { removePhotoFromDraft } from '@/src/features/draft-submission/hooks/removePhotoFromDraft'
import {
  acceptsNewPhotos,
  draftReadyOrAlert,
  useDraftStartupStore,
} from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { gallerySavePermission } from '@/src/features/permissions/lib/gallerySavePermission'
import {
  deleteCapturedPhotoFile,
  releaseCapturedPhotoFile,
  retainCapturedPhotoFile,
} from '@/src/features/draft-submission/lib/capturedPhotoFiles'
import { syncPhotoUploads } from '@/src/features/draft-submission/lib/upload/draftUploads'
import type { SubmissionPhoto } from '@/src/shared/types'
import {
  buildSubmissionPhotoFromCapture,
  type CapturedFrame,
} from '@/src/features/draft-submission/lib/buildSubmissionPhoto'
import { type FlashListRef } from '@shopify/flash-list'
import { Asset } from 'expo-media-library'
import {
  RETURN_TO_OPENER,
  RETURN_TO_OPENER_PARAM,
} from '@/src/shared/lib/navigation'
import { firstParam } from '@/src/shared/utils/routeParam'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, type AppStateStatus, type ViewStyle } from 'react-native'
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

export type FlashMode = 'off' | 'on' | 'auto'
export type CameraPosition = 'back' | 'front'

interface CapturedPhotoWorkflowOptions {
  /**
   * Called before the camera position changes. The native path uses it to drop
   * its ready flag, because flipping rebinds the session.
   */
  onBeforeFlip?: () => void
}

/**
 * Captures that may be unfinished at once. The camera can take the next photo
 * while the last one is processed, but each may hold a full-size RAW in memory.
 * Apple says overlapping captures happen and raise peak memory:
 * https://developer.apple.com/videos/play/wwdc2023/10105/
 */
const MAX_CAPTURES_IN_FLIGHT = 2

interface RunCaptureOptions {
  /**
   * Takes and persists the photo(s). A throw is reported as a failure. Calling
   * `freeShutter` lets the next capture start before this one is saved.
   */
  capture: (freeShutter: () => void) => Promise<void>
  /** Backend telemetry fields added to the failure event. */
  failureProps: () => PostHogEventProperties
  /** Prefix for the failure console log. */
  logTag: string
}

export function useCapturedPhotoWorkflow({
  onBeforeFlip,
}: CapturedPhotoWorkflowOptions = {}) {
  const keepOnDevice = useSettingsStore(
    (s) => s.settings.keep_photos_on_device !== false,
  )

  const addPhoto = usePhotoStore((s) => s.addPhoto)
  const photoSource = usePhotoStore((s) => s.source)
  const draftPhase = useDraftStartupStore((s) => s.phase)
  const canCapture = acceptsNewPhotos(draftPhase) && photoSource !== 'library'

  const [capturedThisSession, setCapturedPhotos] = useState<SubmissionPhoto[]>(
    [],
  )
  // The strip shows only this session's captures that are still in the
  // draft. A submit, Reset or Discard clears the photo store while this
  // screen stays mounted below Home, so the local list alone went stale (#453).
  const draftPhotos = usePhotoStore((s) => s.photos)
  const capturedPhotos = useMemo(() => {
    const inDraft = new Set(draftPhotos.map((p) => p.local_id))
    return capturedThisSession.filter((p) => inDraft.has(p.local_id))
  }, [capturedThisSession, draftPhotos])
  const [flashMode, setFlashMode] = useState<FlashMode>('auto')
  const [position, setPosition] = useState<CameraPosition>('back')
  const listRef = useRef<FlashListRef<SubmissionPhoto>>(null)

  const isFocused = useIsFocused()
  const [appState, setAppState] = useState<AppStateStatus>('active')
  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState)
    return () => sub.remove()
  }, [])
  const isActive = isFocused && appState === 'active'

  const flashOpacity = useSharedValue(0)
  const flashOverlayStyle = useAnimatedStyle<ViewStyle>(() => ({
    opacity: flashOpacity.value,
  }))

  const triggerFlash = useCallback(() => {
    flashOpacity.value = withTiming(
      1,
      { duration: 25, easing: Easing.out(Easing.quad) },
      () => {
        flashOpacity.value = withTiming(0, { duration: 180 })
      },
    )
  }, [flashOpacity])

  // Gallery writes are collected rather than performed per frame. Awaiting
  // MediaLibrary inside a burst loop bounded the burst rate by gallery I/O
  // instead of by the camera.
  const pendingGallerySaves = useRef<string[]>([])

  /**
   * Turns a capture into a stored, uploading SubmissionPhoto. Throws if the
   * capture reported no usable dimensions or a non-local uri, so the caller's
   * failure telemetry sees it.
   */
  const persistCapturedPhoto = useCallback(
    (frame: CapturedFrame, shutterTime: string): SubmissionPhoto => {
      try {
        if (
          !acceptsNewPhotos(useDraftStartupStore.getState().phase) ||
          usePhotoStore.getState().source === 'library'
        ) {
          throw new Error('Camera capture is not available')
        }
        // Backstop for a burst frame already in flight at the cap.
        if (isAtPhotoLimit()) throw new Error('Photo limit reached')
        const submission = buildSubmissionPhotoFromCapture(frame, shutterTime)

        if (keepOnDevice) {
          retainCapturedPhotoFile(submission.uri)
          pendingGallerySaves.current.push(submission.uri)
        }

        addPhoto(submission)
        // The stored copy carries its upload slot; the upload needs it.
        const stored = usePhotoStore
          .getState()
          .photos.find((p) => p.local_id === submission.local_id)
        if (!stored) throw new Error('Photo limit reached')
        setCapturedPhotos((prev) => [...prev, stored])

        return stored
      } catch (error) {
        // A DNG whose photo never joined the draft has no other owner to
        // delete it, and it is never saved to the gallery.
        if (frame.rawUri) deleteCapturedPhotoFile(frame.rawUri)
        throw error
      }
    },
    [addPhoto, keepOnDevice],
  )

  /**
   * Starts the background upload for every photo persistCapturedPhoto has
   * stored. The facade reads the user, the draft and each slotted copy.
   */
  const startPhotoUpload = useCallback(() => syncPhotoUploads(), [])

  /**
   * Writes every collected capture to the gallery. Called once after a capture
   * sequence finishes, not once per frame.
   */
  const flushGallerySaves = useCallback(async () => {
    const uris = pendingGallerySaves.current
    pendingGallerySaves.current = []
    if (uris.length === 0) return
    let permitted = false
    try {
      permitted = await gallerySavePermission.check()
    } catch (error) {
      reportError('[useCapturedPhotoWorkflow] gallery permission:', error)
    }
    if (!permitted) {
      uris.forEach(releaseCapturedPhotoFile)
      return
    }

    for (const uri of uris) {
      try {
        await Asset.create(uri)
      } catch (error) {
        reportError('[useCapturedPhotoWorkflow] Asset.create:', error)
      } finally {
        releaseCapturedPhotoFile(uri)
      }
    }
  }, [])

  const [isTakingPhoto, setIsTakingPhoto] = useState(false)
  // Mirrors isTakingPhoto so a capture callback can read it without listing
  // state it sets itself as a dependency, which recreated the callback twice
  // per capture and re-rendered the shutter.
  const isTakingPhotoRef = useRef(false)
  const capturesInFlight = useRef(0)
  // Only the newest capture holds the shutter; null once it has let go. An
  // older one can be saved after it starts (the overlap cited above).
  const shutterHolder = useRef<symbol | null>(null)

  const updateTakingPhoto = useCallback(() => {
    const taking =
      shutterHolder.current !== null ||
      capturesInFlight.current >= MAX_CAPTURES_IN_FLIGHT
    isTakingPhotoRef.current = taking
    setIsTakingPhoto(taking)
  }, [])

  /**
   * Runs one capture sequence. Callers check their own readiness first; this
   * owns the shared lifecycle so the two backends cannot drift.
   */
  const runCapture = useCallback(
    async ({ capture, failureProps, logTag }: RunCaptureOptions) => {
      if (isTakingPhotoRef.current) return
      // A capture still being saved will take a slot too.
      if (photoSlotsLeft() <= capturesInFlight.current) {
        showPhotoLimitReached()
        return
      }
      const thisCapture = Symbol('capture')
      const freeShutter = () => {
        if (shutterHolder.current === thisCapture) shutterHolder.current = null
        updateTakingPhoto()
      }
      shutterHolder.current = thisCapture
      capturesInFlight.current += 1
      updateTakingPhoto()
      triggerFlash()
      try {
        await capture(freeShutter)
      } catch (error) {
        reportError(`[${logTag}] capture:`, error)
        captureEvent(EVENTS.PHOTO_CAPTURE_FAILED, failureProps())
      } finally {
        capturesInFlight.current -= 1
        freeShutter()
        void flushGallerySaves()
      }
    },
    [flushGallerySaves, triggerFlash, updateTakingPhoto],
  )

  const hasStartedLocationCapture = useRef(false)
  useEffect(() => {
    if (!canCapture || hasStartedLocationCapture.current) return
    hasStartedLocationCapture.current = true
    void startCameraLiveFix()
  }, [canCapture])

  const handleDiscardPhoto = useCallback((localId: string) => {
    setCapturedPhotos((prev) => prev.filter((p) => p.local_id !== localId))
    removePhotoFromDraft(localId)
  }, [])

  const cycleFlash = useCallback(() => {
    setFlashMode((m) => (m === 'auto' ? 'on' : m === 'on' ? 'off' : 'auto'))
  }, [])

  const flipCamera = useCallback(() => {
    onBeforeFlip?.()
    setPosition((p) => (p === 'back' ? 'front' : 'back'))
  }, [onBeforeFlip])

  // Pops back to the Sighting Details that opened Camera for more photos,
  // or takes Camera's place. navigate pushed another above Camera each time.
  // Opened from Cat Observations, Done goes back there: dismissing to
  // Sighting Details would drop its unsaved cat (#583).
  const returnTo = firstParam(useLocalSearchParams()[RETURN_TO_OPENER_PARAM])
  const handleDone = useCallback(() => {
    void draftReadyOrAlert().then((ready) => {
      if (!ready) return
      if (returnTo === RETURN_TO_OPENER) router.back()
      else router.dismissTo('/submission/create')
    })
  }, [returnTo])
  const handleClose = useCallback(() => router.back(), [])

  const renderItem = useCallback(
    ({ item, index }: { item: SubmissionPhoto; index: number }) => (
      <CameraThumb
        uri={item.uri}
        badgeCount={
          index === capturedPhotos.length - 1 ? capturedPhotos.length : 0
        }
        onRemove={() => handleDiscardPhoto(item.local_id)}
        label={formatCopy(cameraCopy.photoOf, {
          number: index + 1,
          count: capturedPhotos.length,
        })}
      />
    ),
    [capturedPhotos.length, handleDiscardPhoto],
  )

  const keyExtractor = useCallback((item: SubmissionPhoto) => item.local_id, [])

  // ponytail: one animated scroll per captured frame, so a burst still lands a
  // scroll between captures. Drop the animation while a sequence is running if
  // on-device profiling shows it costing frames.
  useEffect(() => {
    if (capturedPhotos.length > 0) {
      listRef.current?.scrollToEnd({ animated: true })
    }
  }, [capturedPhotos.length])

  useEffect(() => {
    if (!keepOnDevice) return
    void gallerySavePermission.request()
  }, [keepOnDevice])

  return {
    keepOnDevice,
    canCapture,
    isActive,
    capturedPhotos,
    listRef,
    renderItem,
    keyExtractor,
    handleDiscardPhoto,
    flashMode,
    cycleFlash,
    position,
    flipCamera,
    flashOverlayStyle,
    persistCapturedPhoto,
    startPhotoUpload,
    flushGallerySaves,
    isTakingPhoto,
    isTakingPhotoRef,
    runCapture,
    handleDone,
    handleClose,
  }
}
