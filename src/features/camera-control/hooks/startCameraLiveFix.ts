/**
 * features/camera-control/hooks/startCameraLiveFix.ts
 * The camera's start of a Live fix. It first asks for any Location access
 * that is missing, even while a watch runs (#611): capture becoming possible
 * is when the user needs a fix (Apple HIG: ask when the feature is used). A
 * denial falls back to the Map picker (ADR 0002).
 */

import {
  captureSession,
  startLocationCapture,
} from '@/src/core/location/liveFix'
import { askForLocationAccess } from '@/src/features/permissions/hooks/locationAccessPrompt'
import { hasAcceptedConsent } from '@/src/shared/consent/useConsentStore'

export async function startCameraLiveFix(): Promise<void> {
  if (!hasAcceptedConsent()) return
  const isCurrent = captureSession()
  await askForLocationAccess(() => {
    if (isCurrent()) void startLocationCapture()
  })
  if (isCurrent()) await startLocationCapture()
}
