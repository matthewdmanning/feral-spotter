/**
 * features/camera-control/hooks/useRawJpegCheck.ts
 * Once per app start, asks the native camera whether the back camera saves
 * RAW+JPEG, so Settings and the camera can name the file type before the
 * camera first opens. Waits for an idle moment: the check starts
 * CameraX, which must not hold up the first screen. Android only: iPhone
 * learns the answer when the camera first opens, and reads as JPEG until then.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import {
  isNativeIdentificationCameraAvailable,
  rawJpegSupported,
} from '@/modules/native-identification-camera'
import { useCameraCapabilityStore } from '@/src/shared/hooks/useCameraCapabilityStore'

export function useRawJpegCheck(): void {
  useEffect(() => {
    if (Platform.OS !== 'android' || !isNativeIdentificationCameraAvailable())
      return
    let cancelled = false
    const cancel = whenIdle(() => {
      void rawJpegSupported()
        .then((supported) => {
          // A live camera session may have answered first; it is the truth.
          const store = useCameraCapabilityStore.getState()
          if (
            cancelled ||
            supported === null ||
            store.rawJpegSupported !== null
          )
            return
          store.setRawJpegSupported(supported)
        })
        .catch(() => captureHandledError('[useRawJpegCheck]'))
    })
    return () => {
      cancelled = true
      cancel()
    }
  }, [])
}

/** Runs `task` at an idle moment; a timer where the runtime has no idle callback (Jest). */
function whenIdle(task: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(task)
    return () => cancelIdleCallback(handle)
  }
  const timer = setTimeout(task, 0)
  return () => clearTimeout(timer)
}
