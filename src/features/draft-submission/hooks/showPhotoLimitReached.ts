/**
 * hooks/showPhotoLimitReached.ts
 * The photo-limit popup. A full Sighting is no dead end: it offers Manage
 * Photos, where the user removes one to add another (#610).
 */

import { openManagePhotos } from '@/src/features/draft-submission/hooks/catPass'
import {
  commonCopy,
  formatCopy,
  submissionCopy,
} from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'
import { MAX_PHOTOS } from '@/src/shared/config/constants'

export function showPhotoLimitReached(): void {
  showAlert(
    submissionCopy.photoLimitTitle,
    formatCopy(submissionCopy.photoLimitMessage, { max: MAX_PHOTOS }),
    [
      { text: commonCopy.ok, style: 'cancel' },
      {
        text: submissionCopy.managePhotos.title,
        onPress: () => openManagePhotos(),
      },
    ],
  )
}
