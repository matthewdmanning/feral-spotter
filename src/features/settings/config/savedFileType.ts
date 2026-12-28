/**
 * features/settings/config/savedFileType.ts
 * Which file a capture saves. Low light and Fine detail save RAW+JPEG where
 * the camera can (FieldCaptureConfig.kt, RAW_THEN_JPEG); every other mode,
 * and every camera without RAW, saves JPEG. iPhone has no modes: each capture
 * saves RAW+JPEG where the camera can (NativeIdentificationCameraView.swift).
 */

import type { NativeFieldCondition } from '@/modules/native-identification-camera/src/types'
import { CAMERA_FIELD_CONDITION } from '@/src/shared/config/constants'

export type SavedFileType = 'jpeg' | 'raw_jpeg'

const RAW_FIELD_CONDITIONS: readonly NativeFieldCondition[] = [
  'low_light',
  'fine_detail',
]

/** True when a capture in `mode` asks for RAW+JPEG. iPhone always asks. */
export const requestsRaw = (
  mode: NativeFieldCondition | null,
  platform: string,
): boolean =>
  platform === 'ios' || (mode !== null && RAW_FIELD_CONDITIONS.includes(mode))

/**
 * The mode the camera runs: the user's pick, or the build default until they
 * pick. Null is a pick (Standard), so it does not fall through.
 */
export const chosenFieldCondition = (
  picked: NativeFieldCondition | null | undefined,
): NativeFieldCondition | null =>
  picked === undefined ? CAMERA_FIELD_CONDITION : picked

/**
 * The file `mode` saves. `rawJpegSupported` null (not yet known)
 * reads as JPEG: RAW is never promised before the camera confirms it.
 */
export const savedFileType = (
  mode: NativeFieldCondition | null,
  rawJpegSupported: boolean | null,
  platform: string,
): SavedFileType =>
  requestsRaw(mode, platform) && rawJpegSupported === true ? 'raw_jpeg' : 'jpeg'

/** The native ready event's `outputFormat`, when it names a known type. */
export const asSavedFileType = (
  value: string | undefined,
): SavedFileType | null =>
  value === 'jpeg' || value === 'raw_jpeg' ? value : null
