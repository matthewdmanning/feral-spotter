/**
 * features/draft-submission/components/ProfilePicPicker.tsx
 * Cat Form row: one crop per photo this cat is boxed in. Tapping a crop opens
 * a full-screen swipeable photo preview. Changing the cat's Profile Pic only
 * happens via the dedicated button inside the preview. Until the user picks
 * one, the first box is the Profile Pic and shows the star badge — the same
 * rule Submit applies (lib/submission/profilePhoto.ts), so what is starred is
 * what is saved.
 *
 * Hidden when the cat has no box (a cat described without annotating).
 */

import { formatCopy, submissionCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { CatCrop } from '@/src/shared/ui/atoms/CatCrop'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { Text } from '@/src/shared/ui/atoms/Text'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { resolveProfileBox } from '@/src/features/draft-submission/lib/profilePhoto'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import { Image } from 'expo-image'
import { StarIcon } from 'phosphor-react-native/src/icons/Star'
import { XIcon } from 'phosphor-react-native/src/icons/X'
import { useState } from 'react'
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useUnistyles } from 'react-native-unistyles'
import { useShallow } from 'zustand/react/shallow'
import { styles } from './ProfilePicPicker.styles'

const catCopy = submissionCopy.cat

/** Above the 48 dp touch target, small enough that three fit a phone row. */
const CROP_SIZE = 72

interface ProfilePicPickerProps {
  catId: string
  value: string | undefined
  onChange: (photoLocalId: string) => void
}

export function ProfilePicPicker({
  catId,
  value,
  onChange,
}: ProfilePicPickerProps) {
  const { theme } = useUnistyles()
  const insets = useSafeAreaInsets()
  const { width: windowWidth } = useWindowDimensions()
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const [viewerHeight, setViewerHeight] = useState(0)

  // Confirmation order, as Submit reads it: the first box is the fallback.
  const boxes = useBoundingBoxStore(useShallow((s) => s.getBoxesForCat(catId)))
  const catColor = useBoundingBoxStore(
    (s) => theme.catPalette[s.catColors[catId]],
  )
  const photos = usePhotoStore((s) => s.photos)
  if (boxes.length === 0) return null

  const selectedPhotoId = resolveProfileBox(boxes, value)?.photo_local_id
  const activeBox =
    viewerIndex !== null ? boxes[Math.min(viewerIndex, boxes.length - 1)] : null
  const activeIndex =
    viewerIndex !== null ? Math.min(viewerIndex, boxes.length - 1) : 0
  const isActiveSelected =
    activeBox !== null && activeBox.photo_local_id === selectedPhotoId

  const closeViewer = () => setViewerIndex(null)

  const handleMomentumScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) => {
    if (windowWidth <= 0) return
    const next = Math.round(event.nativeEvent.contentOffset.x / windowWidth)
    setViewerIndex(Math.max(0, Math.min(next, boxes.length - 1)))
  }

  const handleSetProfilePic = () => {
    if (!activeBox || isActiveSelected) return
    selectionHaptic()
    onChange(activeBox.photo_local_id)
  }

  return (
    <GlassSurface kind="card" style={styles.root}>
      <Text style={styles.label}>{catCopy.profilePic}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        accessibilityLabel={catCopy.profilePic}
      >
        {boxes.map((box, index) => {
          const photo = photos.find((p) => p.local_id === box.photo_local_id)
          const selected = box.photo_local_id === selectedPhotoId
          return (
            <Pressable
              key={box.id}
              onPress={() => setViewerIndex(index)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={formatCopy(catCopy.previewPhoto, {
                number: index + 1,
                count: boxes.length,
              })}
              style={styles.option}
            >
              <CatCrop
                uri={photo?.uri}
                box={box}
                size={CROP_SIZE}
                borderColor={selected ? catColor : undefined}
                style={selected && styles.selected}
                accessibilityLabel={formatCopy(catCopy.photo, {
                  number: index + 1,
                })}
              />
              {selected && (
                <View style={styles.badge}>
                  <StarIcon
                    size={theme.iconSize.sm}
                    color={theme.colors.accentText}
                    weight="fill"
                  />
                </View>
              )}
            </Pressable>
          )
        })}
      </ScrollView>

      <Modal
        visible={viewerIndex !== null}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeViewer}
      >
        <View style={styles.modal}>
          <View style={[styles.modalTopBar, { paddingTop: insets.top }]}>
            <Text style={styles.modalCounter}>
              {formatCopy(catCopy.previewCounter, {
                current: activeIndex + 1,
                total: boxes.length,
              })}
            </Text>
            <Pressable
              onPress={closeViewer}
              style={styles.modalClose}
              accessibilityRole="button"
              accessibilityLabel={catCopy.closePreview}
            >
              <XIcon size={theme.iconSize.lg} color={theme.colors.onCamera} />
            </Pressable>
          </View>

          <View
            style={styles.modalCarousel}
            onLayout={(e) => setViewerHeight(e.nativeEvent.layout.height)}
          >
            {viewerIndex !== null && viewerHeight > 0 && (
              <FlatList
                data={boxes}
                keyExtractor={(item) => item.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                initialScrollIndex={activeIndex}
                getItemLayout={(_, index) => ({
                  length: windowWidth,
                  offset: windowWidth * index,
                  index,
                })}
                onMomentumScrollEnd={handleMomentumScrollEnd}
                renderItem={({ item, index }) => {
                  const photo = photos.find(
                    (p) => p.local_id === item.photo_local_id,
                  )
                  return (
                    <View style={{ width: windowWidth, height: viewerHeight }}>
                      <Image
                        source={{ uri: photo?.uri }}
                        cachePolicy="memory-disk"
                        style={styles.modalImage}
                        contentFit="contain"
                        allowDownscaling={false}
                        accessibilityLabel={formatCopy(catCopy.photo, {
                          number: index + 1,
                        })}
                      />
                    </View>
                  )
                }}
              />
            )}
          </View>

          <View
            style={[
              styles.modalFooter,
              { paddingBottom: Math.max(insets.bottom, theme.spacing.lg) },
            ]}
          >
            {isActiveSelected ? (
              <View style={styles.selectedPill}>
                <StarIcon
                  size={theme.iconSize.md}
                  color={theme.colors.accentText}
                  weight="fill"
                />
                <Text style={styles.selectedPillText}>
                  {catCopy.selectedProfilePic}
                </Text>
              </View>
            ) : (
              <AppButton onPress={handleSetProfilePic}>
                {catCopy.setAsProfilePic}
              </AppButton>
            )}
          </View>
        </View>
      </Modal>
    </GlassSurface>
  )
}
