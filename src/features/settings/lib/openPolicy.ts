/**
 * Opens a published policy in the browser. A device with no handler gets a
 * message, not a silent tap.
 */

import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { reportError } from '@/src/shared/analytics/analytics'
import { showError } from '@/src/shared/hooks/useUIStore'
import { Linking } from 'react-native'

export async function openPolicy(url: string): Promise<void> {
  try {
    await Linking.openURL(url)
  } catch (error) {
    reportError('[settings] open policy', error)
    showError(
      settingsCopy.policyOpenFailedTitle,
      settingsCopy.policyOpenFailedMessage,
    )
  }
}
