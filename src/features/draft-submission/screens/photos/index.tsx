/**
 * features/draft-submission/screens/photos/index.tsx
 * Manage Photos (#610): remove photos from the current Sighting, or add more.
 * A camera photo's file is deleted with it; a Library pick leaves only the
 * app's copy behind. New photos go on to Box Annotation, otherwise the user
 * lands on Sighting Details.
 */

import { confirmRemovePhoto } from '@/src/features/draft-submission/hooks/confirmRemovePhoto'
import { useManagePhotos } from '@/src/features/draft-submission/hooks/useManagePhotos'
import { usePhotoEntrypoints } from '@/src/workflows/photo-entry/hooks/usePhotoEntrypoints'
import {
  commonCopy,
  formatCopy,
  submissionCopy,
} from '@/src/shared/config/text'
import { useBackHandler } from '@/src/shared/hooks/useBackHandler'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { Image } from 'expo-image'
import { ScrollView, View } from 'react-native'
import { styles } from './index.styles'

const copy = submissionCopy.managePhotos

export default function ManagePhotosScreen() {
  const { photos, done } = useManagePhotos()
  const { addMore, addMoreAndReturn } = usePhotoEntrypoints()
  useBackHandler(() => {
    done()
    return true
  })

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        {photos.length === 0 && <Text style={styles.empty}>{copy.empty}</Text>}
        <View style={styles.grid}>
          {photos.map((photo, i) => (
            <View key={photo.local_id} style={styles.tile}>
              <Image
                source={{ uri: photo.uri }}
                style={styles.photo}
                contentFit="cover"
                accessible
                accessibilityLabel={formatCopy(copy.photo, { number: i + 1 })}
              />
              <AppButton
                variant="danger"
                size="compact"
                accessibilityLabel={formatCopy(copy.removePhoto, {
                  number: i + 1,
                })}
                onPress={() => confirmRemovePhoto(photo.local_id)}
              >
                {commonCopy.remove}
              </AppButton>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={styles.bottomActions}>
        <ButtonRow>
          <AppButton variant="secondary" onPress={addMoreAndReturn}>
            {addMore.label}
          </AppButton>
          <AppButton onPress={done}>{copy.done}</AppButton>
        </ButtonRow>
      </View>
    </View>
  )
}
