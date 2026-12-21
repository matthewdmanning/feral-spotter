/**
 * features/camera-control/components/CameraCapabilityRuntime.tsx
 * Mounts useRawJpegCheck once, in AppProviders. Renders nothing.
 */

import { useRawJpegCheck } from '@/src/features/camera-control/hooks/useRawJpegCheck'

export function CameraCapabilityRuntime() {
  useRawJpegCheck()
  return null
}
