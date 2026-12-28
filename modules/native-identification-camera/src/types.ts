import type { StyleProp, ViewStyle } from 'react-native'

export type NativeCameraPosition = 'back' | 'front'
export type NativeFlashMode = 'off' | 'on' | 'auto'

/**
 * Android only. A field condition selects a candidate still-capture config
 * (`FieldCaptureConfig.kt`) in place of the capture tuning. The preview is the
 * same whichever is set. The names must match `FieldCondition.telemetryName`
 * in Kotlin; this list is the only JS copy.
 *
 * `night` is the device's own Night shot (CameraX Extensions `NIGHT`). It is
 * JPEG only and runs only where the camera reports it; elsewhere the view runs
 * `low_light` and says so (`NativeCameraReadyEvent.fieldCondition` is what
 * ran, `requestedFieldCondition` what was asked). Use
 * `NativeCameraReadyEvent.availableFieldConditions` to offer only the modes
 * the camera can run.
 */
export const NATIVE_FIELD_CONDITIONS = [
  'low_light',
  'distant_motion',
  'fine_detail',
  'night',
] as const

export type NativeFieldCondition = (typeof NATIVE_FIELD_CONDITIONS)[number]

/**
 * A capture result. The view reports what it produced and nothing more: the
 * capture instant is stamped in JS at the shutter, because a native stamp
 * meant a different instant on each platform.
 */
export interface NativeCapturedPhoto {
  uri: string
  width: number
  height: number
  /** Android only: the capture mode CameraX ran for this capture, after any ZSL fallback. */
  captureMode?: string
  /**
   * The DNG written beside the JPEG: on Android when the field capture config
   * resolved to RAW+JPEG, on iOS (Apple ProRAW) wherever the camera supports it.
   * `uri` is still the JPEG. Absent when no DNG was kept.
   * It is a cache file; the draft deletes it after a send or a discard.
   */
  rawUri?: string
  /**
   * The settings this capture ran with, by name, as strings. Both platforms
   * send the tuning, flash mode, camera id, requested and delivered format,
   * output size, and `exposure_time_us` and `iso`: what the saved photo was
   * actually taken with, from its EXIF, each absent when not known. Android
   * (`CaptureSettings.kt`) adds capture mode, field condition, JPEG quality,
   * frame-rate range, and each Camera2 key it set. iOS (`CapturedPhoto.swift`)
   * adds the quality prioritization and the DNG's format and compression.
   * Written to the photo's Storage metadata as-is.
   */
  captureSettings?: Readonly<Record<string, string>>
}

/**
 * What the view reports once a session is bound. requestedCaptureTuning names
 * the tuning combination the settings asked for. captureMode (Android only)
 * names the mode CameraX runs after any ZSL fallback, assuming flash off; each
 * capture reports its own.
 */
export interface NativeCameraReadyEvent {
  requestedCaptureTuning?: string
  captureMode?: string
  /** Android only: the bound resolution configuration disables ZSL. */
  zslDisabledByConfig?: boolean
  /** Android only, present when a field condition built the capture use case. */
  fieldCondition?: NativeFieldCondition
  /** Android only: set when `night` was requested but `low_light` ran instead. */
  requestedFieldCondition?: NativeFieldCondition
  /**
   * Android only: the field conditions this camera can run. Every condition is
   * listed except `night` when the device lacks the Night extension (it is
   * checked per lens facing). Sent with every ready event, so a mode selector
   * can hide what is missing. Absent on iOS. Until it is known (no ready event
   * yet), offer every condition; `night` falls back to `low_light` anyway.
   * It can change after the ready event: the extension library may answer
   * late, and a failed bind has no ready event. `onCameraFieldConditions`
   * carries each update (`NativeCameraFieldConditionsEvent`).
   */
  availableFieldConditions?: NativeFieldCondition[]
  /** What a capture saves: `jpeg` or `raw_jpeg`, after the device's format check. */
  outputFormat?: string
}

/**
 * Android only: the field conditions the camera can run, re-sent when they
 * change after a ready event (the extensions manager answered late, or a bind
 * failed). Same meaning as `NativeCameraReadyEvent.availableFieldConditions`.
 * A late answer rebinds the session only when `night` is the requested
 * condition; otherwise this event is all the host hears.
 */
export interface NativeCameraFieldConditionsEvent {
  availableFieldConditions?: NativeFieldCondition[]
}

/**
 * Android only: the preview zoom crossed 1x. `zoomed` is true once a pinch
 * magnifies the preview and false when it is back at 1x (the pinch returned,
 * the camera flipped or rebound, or pinch zoom was turned off). Sent on
 * change only, never on every pinch step. No event means not zoomed.
 */
export interface NativeCameraZoomChangeEvent {
  zoomed: boolean
}

/**
 * One session diagnostic from the native view. `event` names what happened and
 * the rest of the payload is whatever that event reports, so the React Native
 * layer can forward it without knowing the set of events.
 */
export interface NativeCameraDiagnosticEvent {
  event: string
  [field: string]: string | number | boolean | undefined
}

export interface NativeCaptureOptions {
  flashMode: NativeFlashMode
}

export interface NormalizedSubjectRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface NativeIdentificationCameraRef {
  capture(options: NativeCaptureOptions): Promise<NativeCapturedPhoto>
  focus(point: { x: number; y: number }): Promise<boolean>
  setSubjectRegion(region: NormalizedSubjectRegion | null): Promise<boolean>
}

export interface NativeIdentificationCameraProps {
  isActive: boolean
  position: NativeCameraPosition
  maxDetail: boolean
  motionPriority: boolean
  /** Android only. Absent or null keeps the capture tuning. */
  fieldCondition?: NativeFieldCondition | null
  subjectMetering: boolean
  /**
   * Pinch to zoom the preview. On Android this magnifies the preview only: the
   * sensor stays at 1x, so the saved photo is still full field and full
   * resolution, and a small map shows the part on screen. iOS still zooms the
   * camera itself, so an iOS capture is cropped.
   */
  pinchZoom: boolean
  /** Driven by the camera_performance_checks setting. Off means the view reports nothing. */
  diagnostics: boolean
  onCameraReady?: (event: { nativeEvent?: NativeCameraReadyEvent }) => void
  onCameraDiagnostic?: (event: {
    nativeEvent?: NativeCameraDiagnosticEvent
  }) => void
  onCameraFieldConditions?: (event: {
    nativeEvent?: NativeCameraFieldConditionsEvent
  }) => void
  onCameraZoomChange?: (event: {
    nativeEvent?: NativeCameraZoomChangeEvent
  }) => void
  /**
   * iOS 17+ only: the camera can start another photo, which can be before the
   * last `capture` promise settles. Without it, wait for that promise.
   */
  onCaptureAvailable?: () => void
  onCameraError?: (event: { nativeEvent?: { message?: string } }) => void
  style?: StyleProp<ViewStyle>
}
