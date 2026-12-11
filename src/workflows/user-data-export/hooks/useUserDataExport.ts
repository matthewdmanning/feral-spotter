/**
 * workflows/user-data-export/hooks/useUserDataExport.ts
 * Download My Data (ADR-0011): the server stores the copy and answers a
 * short-lived link; the browser opens it and downloads the file. The app
 * saves nothing itself, so it needs no folder picker or file permissions.
 */

import { useCallback, useRef, useState } from 'react'
import { Linking } from 'react-native'
import { userDataExportCopy } from '@/src/features/settings/copy/settingsCopy'
import { reportError } from '@/src/shared/analytics/analytics'
import { EXPORT_USER_DATA_URL } from '@/src/shared/config/constants'
import { showError } from '@/src/shared/hooks/useUIStore'
import { requestExportLink } from '@/src/workflows/user-data-export/lib/exportLink'

export function useUserDataExport() {
  const [exporting, setExporting] = useState(false)
  const running = useRef(false)

  const download = useCallback(async () => {
    if (running.current) return
    running.current = true
    setExporting(true)
    try {
      const { url } = await requestExportLink()
      await Linking.openURL(url)
    } catch (error) {
      reportError('Could not download user data', error)
      showError(
        userDataExportCopy.failedTitle,
        userDataExportCopy.failedMessage,
      )
    } finally {
      running.current = false
      setExporting(false)
    }
  }, [])

  return { available: !!EXPORT_USER_DATA_URL, exporting, download }
}
