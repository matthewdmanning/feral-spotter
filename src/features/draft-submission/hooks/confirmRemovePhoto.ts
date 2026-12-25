/**
 * hooks/confirmRemovePhoto.ts
 * Asks before a photo leaves the draft, unless the user chose not to be
 * asked. Box Annotation and Manage Photos share it.
 */

import { removePhotoFromDraft } from '@/src/features/draft-submission/hooks/removePhotoFromDraft'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { annotateCopy, commonCopy } from '@/src/shared/config/text'
import { showAlert } from '@/src/shared/hooks/useUIStore'

export function confirmRemovePhoto(localId: string): void {
  const { settings, updateSetting } = useSettingsStore.getState()
  const remove = () => removePhotoFromDraft(localId)
  if (settings.skip_photo_remove_confirm) {
    remove()
    return
  }
  showAlert(annotateCopy.removeTitle, annotateCopy.removeMessage, [
    { text: commonCopy.cancel, style: 'cancel' },
    {
      text: annotateCopy.removeDontAsk,
      style: 'destructive',
      onPress: () => {
        updateSetting('skip_photo_remove_confirm', true)
        remove()
      },
    },
    { text: commonCopy.remove, style: 'destructive', onPress: remove },
  ])
}
