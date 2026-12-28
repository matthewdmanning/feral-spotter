/**
 * shared/hooks/useCameraCapabilityStore.ts
 * What this device's camera can save, learned at app start
 * (CameraCapabilityRuntime) and corrected by each camera session. Not
 * persisted: a fresh check runs every start, so an OS or camera update is
 * picked up.
 */

import { create } from 'zustand'

interface CameraCapabilityState {
  /** RAW+JPEG: Low light and Fine detail on Android, any capture on iPhone; null until known. */
  rawJpegSupported: boolean | null
  setRawJpegSupported: (supported: boolean) => void
}

export const useCameraCapabilityStore = create<CameraCapabilityState>()(
  (set) => ({
    rawJpegSupported: null,
    setRawJpegSupported: (rawJpegSupported) => set({ rawJpegSupported }),
  }),
)

/** Records RAW support from outside React, such as a camera event handler. */
export const recordRawJpegSupport = (supported: boolean): void =>
  useCameraCapabilityStore.getState().setRawJpegSupported(supported)
