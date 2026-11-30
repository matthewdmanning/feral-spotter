/**
 * features/settings/hooks/useUserDataExport.ts
 * Download My Data: the user picks a folder, the server builds the copy,
 * and the app saves it there as one JSON file. Cancelling the picker does
 * nothing; a failed download saves nothing.
 */

import { useCallback, useRef, useState } from 'react'
import { Directory } from 'expo-file-system'
import { userDataExportCopy } from '@/src/features/settings/copy/settingsCopy'
import {
  exportFileName,
  fetchUserDataExport,
} from '@/src/features/settings/lib/userDataExport'
import { reportError } from '@/src/shared/analytics/analytics'
import { EXPORT_USER_DATA_URL } from '@/src/shared/config/constants'
import { formatCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'

/** `name.json`, else `name-2.json`, … : never overwrite an earlier copy. */
function freeName(folder: Directory, name: string): string {
  const taken = new Set(folder.list().map((entry) => entry.name))
  const stem = name.replace(/\.json$/, '')
  let candidate = name
  for (let n = 2; taken.has(candidate); n++) candidate = `${stem}-${n}.json`
  return candidate
}

export function useUserDataExport() {
  const [exporting, setExporting] = useState(false)
  const running = useRef(false)

  const download = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      let folder: Directory
      try {
        folder = await Directory.pickDirectoryAsync()
      } catch {
        return // Cancelled: the user chose not to save.
      }
      setExporting(true)
      try {
        const text = await fetchUserDataExport()
        const fileName = freeName(folder, exportFileName())
        folder.createFile(fileName, 'application/json').write(text)
        showSuccess(
          userDataExportCopy.savedTitle,
          formatCopy(userDataExportCopy.savedMessageTemplate, { fileName }),
        )
      } catch (error) {
        reportError('Could not download user data', error)
        showError(
          userDataExportCopy.failedTitle,
          userDataExportCopy.failedMessage,
        )
      }
    } finally {
      running.current = false
      setExporting(false)
    }
  }, [])

  return { available: !!EXPORT_USER_DATA_URL, exporting, download }
}
