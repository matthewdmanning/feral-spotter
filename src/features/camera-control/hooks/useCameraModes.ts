/**
 * The camera mode strip's state: which modes the camera can run, which one is
 * chosen, and the actions that change it. The store owns the persisted choice;
 * the native view's events own what is available.
 */

import type {
  NativeCameraFieldConditionsEvent,
  NativeCameraReadyEvent,
  NativeFieldCondition,
} from '@/modules/native-identification-camera/src/types'
import {
  neighbourMode,
  offeredModes,
  sameReport,
  shownMode,
  type CameraMode,
} from '@/src/features/camera-control/lib/cameraModes'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'
import {
  asSavedFileType,
  requestsRaw,
  savedFileType,
  type SavedFileType,
} from '@/src/features/settings/config/savedFileType'
import {
  recordRawJpegSupport,
  useCameraCapabilityStore,
} from '@/src/shared/hooks/useCameraCapabilityStore'
import { CAMERA_FIELD_CONDITION } from '@/src/shared/config/constants'
import { useCallback, useMemo, useRef, useState } from 'react'
import { Platform } from 'react-native'

interface CameraModeReport {
  /** What the view can run; null until it first says. */
  reported: NativeFieldCondition[] | null
  /** What the last ready event says ran; null for Standard or none yet. */
  ran: CameraMode
  /** The file the running session saves; null until a ready event says. */
  fileType: SavedFileType | null
  /** The mode that session was asked for: Night when Low light stood in. */
  asked: CameraMode
}

const NOTHING_REPORTED: CameraModeReport = {
  reported: null,
  ran: null,
  fileType: null,
  asked: null,
}

interface CameraModesOptions {
  /** Called when a pick changes the stored mode, which rebinds the camera. */
  onModeChange?: () => void
  /**
   * True while a pick or swipe must do nothing: a capture is running, or the
   * session is still binding. A mode change rebinds the camera, which would
   * fail a capture in flight.
   */
  disabled?: boolean
}

export function useCameraModes({
  onModeChange,
  disabled = false,
}: CameraModesOptions = {}) {
  // Only the Android view runs field conditions; iOS ignores the prop.
  const supported = Platform.OS === 'android'
  const picked = useSettingsStore((s) => s.settings.camera_field_condition)
  // Absent until the user picks: the build variable is a default, not a pick.
  // Null is a pick (Standard), so it must not fall through to the default.
  // Same rule as chosenFieldCondition (Settings), inline here: the React
  // Compiler cannot keep this hook's callbacks memoized around that call.
  const chosen: CameraMode =
    picked === undefined ? CAMERA_FIELD_CONDITION : picked
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const [report, setReport] = useState<CameraModeReport>(NOTHING_REPORTED)
  // The mode to go back to if the bind a pick triggered fails; null when no
  // pick is waiting for its ready event.
  const revertTo = useRef<{ mode: CameraMode } | null>(null)
  const rawJpegSupported = useCameraCapabilityStore((s) => s.rawJpegSupported)

  const keepNight = chosen === 'night'
  const modes = useMemo(
    () => offeredModes(report.reported, keepNight),
    [report.reported, keepNight],
  )
  const selected = shownMode(chosen, modes, report.ran)

  /** From the ready event: it lists what runs and what did run. */
  const handleReady = useCallback(
    (event?: { nativeEvent?: NativeCameraReadyEvent }) => {
      const payload = event?.nativeEvent
      revertTo.current = null
      const next = payload?.availableFieldConditions
      const fileType = asSavedFileType(payload?.outputFormat)
      const ran = payload?.fieldCondition ?? null
      // A RAW session (on iPhone, every session) is the truest check of RAW support: it ran
      // the same device check the startup one did, on the live camera.
      if (fileType && requestsRaw(ran, Platform.OS))
        recordRawJpegSupport(fileType === 'raw_jpeg')
      setReport((current) => ({
        // Absent means "not reported" (iOS, older view), not "none". An equal
        // list keeps its identity so the strip and gesture are not rebuilt.
        reported:
          next === undefined || sameReport(next, current.reported)
            ? current.reported
            : next,
        ran,
        fileType,
        asked: payload?.requestedFieldCondition ?? ran,
      }))
    },
    [],
  )

  /**
   * From onCameraFieldConditions: the list changed after the ready event (the
   * extensions manager answered late). The latest list wins, so Night appears
   * when it turns out to be available.
   */
  const handleFieldConditions = useCallback(
    (event?: { nativeEvent?: NativeCameraFieldConditionsEvent }) => {
      const reported = event?.nativeEvent?.availableFieldConditions
      if (!reported) return
      setReport((current) =>
        sameReport(reported, current.reported)
          ? current
          : { ...current, reported },
      )
    },
    [],
  )

  /** A new bind (camera flip) is checked per lens, so what was reported is stale. */
  const resetReport = useCallback(() => {
    revertTo.current = null
    setReport(NOTHING_REPORTED)
  }, [])

  const select = useCallback(
    (mode: CameraMode) => {
      // Compared with what the strip shows, so a tap on the highlighted
      // fallback chip does not overwrite a stored Night choice.
      if (!supported || disabled || mode === selected) return
      captureEvent(EVENTS.CAMERA_MODE_SELECTED, {
        field_condition_selected: mode ?? 'none',
        field_condition_previous: chosen ?? 'none',
      })
      revertTo.current = { mode: chosen }
      updateSetting('camera_field_condition', mode)
      onModeChange?.()
    },
    [chosen, disabled, onModeChange, selected, supported, updateSetting],
  )

  /**
   * From onCameraError. A bind that a pick caused has no ready event, so the
   * preview would stay dead under a highlighted chip; go back to the mode that
   * was running. A second failure finds nothing to revert, so it cannot loop.
   */
  const handleError = useCallback(() => {
    const pending = revertTo.current
    if (!pending) return
    revertTo.current = null
    updateSetting('camera_field_condition', pending.mode)
    onModeChange?.()
  }, [onModeChange, updateSetting])

  /** Swipe: +1 is the next mode along the strip, -1 the previous. */
  const step = useCallback(
    (direction: 1 | -1) => {
      const target = neighbourMode(selected, modes, direction)
      if (target !== selected) select(target)
    },
    [modes, select, selected],
  )

  return {
    /** False on iOS: the strip is not shown there. */
    supported,
    modes,
    /** The mode the strip highlights. */
    selected,
    /** The field condition to hand the view; null on iOS and for Standard. */
    fieldCondition: supported ? chosen : null,
    /** True while picks and swipes do nothing. */
    disabled,
    /**
     * The file a capture saves now: what the running session reported, or,
     * before it does (or after a pick, until the rebind), the chosen mode's
     * rule.
     */
    fileType:
      report.fileType && report.asked === chosen
        ? report.fileType
        : savedFileType(chosen, rawJpegSupported, Platform.OS),
    select,
    step,
    handleReady,
    handleFieldConditions,
    handleError,
    resetReport,
  }
}
