/**
 * Takes one reading of every device permission, so each change since the last
 * reading is recorded. Kept apart from permissionHistory: the adapters import
 * it to record, so importing them there made a cycle.
 */
import { captureHandledError } from '@/src/shared/analytics/analytics'

/** Load platform adapters only after the account is ready. */
export async function observeDevicePermissions(): Promise<void> {
  const results = await Promise.allSettled([
    import('./cameraPermission').then(({ cameraPermission }) =>
      cameraPermission.check(),
    ),
    import('./locationPermission').then(({ locationPermission }) =>
      locationPermission.check(),
    ),
    import('./libraryPermission').then(({ libraryPermission }) =>
      libraryPermission.check(),
    ),
    import('./gallerySavePermission').then(({ gallerySavePermission }) =>
      gallerySavePermission.check(),
    ),
  ])
  if (results.some((result) => result.status === 'rejected'))
    captureHandledError('[permissions] observe')
}
