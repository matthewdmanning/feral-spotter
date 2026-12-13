/**
 * workflows/user-data-export/hooks/useUserDataExport.ts
 * Download My Data (ADR-0011): the server stores the copy and answers a
 * link; the browser opens it and downloads the file. The app saves nothing
 * itself, so it needs no folder picker or file permissions.
 *
 * Leaving the page cancels a request still running: the browser does not
 * open later over another screen, and no failure is shown for it.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'
import { userDataExportCopy } from '@/src/features/settings/copy/settingsCopy'
import { reportError } from '@/src/shared/analytics/analytics'
import { EXPORT_USER_DATA_URL } from '@/src/shared/config/constants'
import { showError } from '@/src/shared/hooks/useUIStore'
import { requestExportLink } from '@/src/workflows/user-data-export/lib/exportLink'
import { useAuthStore } from '@/src/features/auth/lib/authStore'

export function useUserDataExport() {
  const signedIn = useAuthStore((s) => s.user !== null)
  const [exporting, setExporting] = useState(false)
  const running = useRef<AbortController | null>(null)

  useEffect(() => () => running.current?.abort(), [])

  const download = useCallback(async () => {
    if (running.current) return
    const controller = new AbortController()
    running.current = controller
    setExporting(true)
    try {
      const { url } = await requestExportLink(controller.signal)
      if (controller.signal.aborted) return
      await Linking.openURL(url)
    } catch (error) {
      if (controller.signal.aborted) return
      reportError('Could not download user data', error)
      showError(
        userDataExportCopy.failedTitle,
        userDataExportCopy.failedMessage,
      )
    } finally {
      running.current = null
      if (!controller.signal.aborted) setExporting(false)
    }
  }, [])

  // Offered to a signed-in account where its server endpoint is set.
  return {
    available: signedIn && !!EXPORT_USER_DATA_URL,
    exporting,
    download,
  }
}
