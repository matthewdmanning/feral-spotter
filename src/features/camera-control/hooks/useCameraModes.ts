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
  shownMode,
  type CameraMode,
} from '@/src/features/camera-control/lib/cameraModes'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { captureEvent, EVENTS } from '@/src/shared/analytics/analytics'
import { useCallback, useMemo, useState } from 'react'
import { Platform } from 'react-native'

interface CameraModeReport {
  /** What the view can run; null until it first says. */
  reported: NativeFieldCondition[] | null
  /** What the last ready event says ran; null for Standard or none yet. */
  ran: CameraMode
}

const NOTHING_REPORTED: CameraModeReport = { reported: null, ran: null }

interface CameraModesOptions {
  /** Called when a pick changes the stored mode, which rebinds the camera. */
  onModeChange?: () => void
}

export function useCameraModes({ onModeChange }: CameraModesOptions = {}) {
  // Only the Android view runs field conditions; iOS ignores the prop.
  const supported = Platform.OS === 'android'
  const stored = useSettingsStore((s) => s.settings.camera_field_condition)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const [report, setReport] = useState<CameraModeReport>(NOTHING_REPORTED)

  const modes = useMemo(() => offeredModes(report.reported), [report.reported])
  const selected = shownMode(stored, modes, report.ran)

  /** From the ready event: it lists what runs and what did run. */
  const handleReady = useCallback(
    (event?: { nativeEvent?: NativeCameraReadyEvent }) => {
      const payload = event?.nativeEvent
      setReport((current) => ({
        // Absent means "not reported" (iOS, older view), not "none".
        reported: payload?.availableFieldConditions ?? current.reported,
        ran: payload?.fieldCondition ?? null,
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
      setReport((current) => ({ ...current, reported }))
    },
    [],
  )

  /** A new bind (camera flip) is checked per lens, so what was reported is stale. */
  const resetReport = useCallback(() => setReport(NOTHING_REPORTED), [])

  const select = useCallback(
    (mode: CameraMode) => {
      if (mode === stored) return
      captureEvent(EVENTS.CAMERA_MODE_SELECTED, {
        field_condition_selected: mode ?? 'none',
        field_condition_previous: selected ?? 'none',
      })
      updateSetting('camera_field_condition', mode)
      onModeChange?.()
    },
    [onModeChange, selected, stored, updateSetting],
  )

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
    fieldCondition: supported ? stored : null,
    select,
    step,
    handleReady,
    handleFieldConditions,
    resetReport,
  }
}
