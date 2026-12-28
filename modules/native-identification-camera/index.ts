import { requireOptionalNativeModule } from 'expo'

export { NativeIdentificationCameraView } from './src/NativeIdentificationCameraView'
export type {
  NativeCameraDiagnosticEvent,
  NativeCameraFieldConditionsEvent,
  NativeCameraReadyEvent,
  NativeCameraZoomChangeEvent,
  NativeCapturedPhoto,
  NativeCameraPosition,
  NativeCaptureOptions,
  NativeFieldCondition,
  NativeFlashMode,
  NativeIdentificationCameraProps,
  NativeIdentificationCameraRef,
  NormalizedSubjectRegion,
} from './src/types'

// Whether the native module is linked cannot change while the app runs, so the
// answer is resolved once. The backend switch calls this from a component that
// subscribes to the settings store, so it used to re-run on every settings
// change.
let isAvailable: boolean | null = null

export function isNativeIdentificationCameraAvailable(): boolean {
  isAvailable ??=
    requireOptionalNativeModule('NativeIdentificationCamera') != null
  return isAvailable
}

/**
 * Android only: whether the back camera saves RAW+JPEG in Low light and Fine
 * detail, read without opening the camera. Null where it cannot tell: iOS
 * (its ready event's `outputFormat` says instead), no native module, or a
 * failed read.
 */
export async function rawJpegSupported(): Promise<boolean | null> {
  const module = requireOptionalNativeModule<{
    rawJpegSupported?: () => Promise<boolean | null>
  }>('NativeIdentificationCamera')
  if (!module?.rawJpegSupported) return null
  return (await module.rawJpegSupported()) ?? null
}
