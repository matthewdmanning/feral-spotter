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
import {
  EXPORT_USER_DATA_URL,
  USER_DATA_EXPORT_TIMEOUT_MS,
} from '@/src/shared/config/constants'
import { formatCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'

function isPickerCancelled(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'ERR_PICKER_CANCELLED' ||
      error.code === 'ERR_FILE_PICKING_CANCELLED')
  )
}

function cancelled(): Error {
  return Object.assign(new Error('User data export timed out'), {
    name: 'AbortError',
  })
}

async function fetchWithTimeout(): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(),
    USER_DATA_EXPORT_TIMEOUT_MS,
  )
  let rejectInterrupted: () => void = () => {}
  const interrupted = new Promise<never>((_resolve, reject) => {
    rejectInterrupted = () => reject(cancelled())
    controller.signal.addEventListener('abort', rejectInterrupted)
  })

  try {
    return await Promise.race([
      fetchUserDataExport(controller.signal),
      interrupted,
    ])
  } finally {
    clearTimeout(timer)
    controller.signal.removeEventListener('abort', rejectInterrupted)
  }
}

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
      } catch (error) {
        if (isPickerCancelled(error)) return
        reportError('Could not pick a folder for user data', error)
        showError(
          userDataExportCopy.failedTitle,
          userDataExportCopy.failedMessage,
        )
        return
      }
      setExporting(true)
      let file: ReturnType<Directory['createFile']> | undefined
      try {
        const text = await fetchWithTimeout()
        const fileName = freeName(folder, exportFileName())
        file = folder.createFile(fileName, 'application/json')
        await file.write(text)
        showSuccess(
          userDataExportCopy.savedTitle,
          formatCopy(userDataExportCopy.savedMessageTemplate, { fileName }),
        )
      } catch (error) {
        let cleanupFailed = false
        if (file) {
          try {
            if (file.exists) file.delete()
          } catch (cleanupError) {
            cleanupFailed = true
            reportError(
              'Could not remove incomplete user data export',
              cleanupError,
            )
          }
        }
        reportError('Could not download user data', error)
        showError(
          userDataExportCopy.failedTitle,
          cleanupFailed
            ? userDataExportCopy.cleanupFailedMessage
            : userDataExportCopy.failedMessage,
        )
      }
    } finally {
      running.current = false
      setExporting(false)
    }
  }, [])

  return { available: !!EXPORT_USER_DATA_URL, exporting, download }
}
