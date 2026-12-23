import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import {
  annotateCopy,
  commonCopy,
  formatCopy,
  submissionCopy,
} from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { AnnotateCarouselItem } from '@/src/features/annotate/components/AnnotateCarouselItem'
import {
  EdgeBackSwipe,
  EdgeBackSwipeBar,
} from '@/src/features/annotate/components/EdgeBackSwipe'
import { InsetCropBubble } from '@/src/features/annotate/components/InsetCropBubble'
import { TutorialOverlay } from '@/src/features/annotate/components/TutorialOverlay'
import { ANNOTATION_TUTORIAL_STEPS } from '@/src/features/annotate/config/tutorial'
import type { TutorialStep } from '@/src/shared/types/Tutorial'
import { useAnnotationTutorial } from '@/src/features/annotate/hooks/useAnnotationTutorial'
import { useAnnotatePass } from '@/src/features/annotate/hooks/useAnnotatePass'
import { useBackHandler } from '@/src/shared/hooks/useBackHandler'
import {
  leaveEmptyPass,
  openManagePhotos,
} from '@/src/features/draft-submission/hooks/catPass'
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash'
import { useEffect, useState } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import Carousel from 'react-native-reanimated-carousel'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './index.styles'
import { PHOTO_STATUS_COLOR_KEY } from './photoStatusColors'

export default function AnnotateScreen() {
  const { theme } = useUnistyles()
  const {
    photos,
    activeCatId,
    getPhotoStatus,
    currentIndex,
    carouselRef,
    handleConfirmBox,
    handleNotInPhoto,
    handleForwardSwipe,
    handleBoxingComplete,
    handlePrevPhoto,
    handleCancel,
    handleBack,
    handleRemovePhoto,
  } = useAnnotatePass()
  const [carouselHeight, setCarouselHeight] = useState(0)

  // Annotate never shows empty (#503): once the last photo is removed, the
  // pass ends on Cat List, which asks what next. Nothing renders meanwhile.
  const isEmpty = photos.length === 0
  useEffect(() => {
    if (isEmpty) leaveEmptyPass()
  }, [isEmpty])
  // Back and the Android edge-swipe are the same JS event: both step back one
  // photo and leave from the first (#604). iOS cannot swipe a fullScreenModal
  // away, so EdgeBackSwipe below does the same there.
  useBackHandler(() => {
    handleBack()
    return true
  })
  const { width: screenWidth } = useWindowDimensions()

  const tutorial = useAnnotationTutorial()
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>()
  const ringed = tutorialStep?.highlight ?? []
  const ringsDone = ringed.includes('doneButton')

  if (isEmpty) return null

  const isFirst = currentIndex === 0

  return (
    <View style={styles.root}>
      {/* Top bar */}
      <EdgeBackSwipeBar
        testId="edge-back-top-bar"
        onBack={handleBack}
        style={styles.topBarSwipe}
      >
        <View style={styles.topBar}>
          <View style={styles.topRow}>
            <TextButton onPress={handleCancel} tone="muted">
              {commonCopy.cancel}
            </TextButton>
            <Text style={styles.counter}>
              {formatCopy(annotateCopy.counter, {
                current: currentIndex + 1,
                total: photos.length,
              })}
            </Text>
            {/* STYLE-4: a tap removes (after the confirm, unless the user
              chose "don't ask again"); no gesture hint needed. */}
            <Pressable
              onPress={handleRemovePhoto}
              style={styles.removeBtn}
              accessibilityRole="button"
              accessibilityLabel={annotateCopy.removePhoto}
            >
              <TrashIcon size={theme.iconSize.md} color={theme.colors.muted} />
            </Pressable>
          </View>
          <View style={styles.dotsRow}>
            {photos.map((photo, i) => {
              const s = getPhotoStatus(photo.local_id)
              return (
                <View
                  key={photo.local_id}
                  style={[
                    styles.dot,
                    {
                      width:
                        i === currentIndex
                          ? theme.spacing.xl
                          : theme.spacing.sm,
                      backgroundColor:
                        theme.colors[
                          i === currentIndex
                            ? 'text'
                            : PHOTO_STATUS_COLOR_KEY[s]
                        ],
                    },
                  ]}
                />
              )
            })}
          </View>
        </View>
      </EdgeBackSwipeBar>

      {/* Carousel — flex 1 */}
      <View
        testID="annotate-photo-area"
        style={styles.carousel}
        onLayout={(e) => setCarouselHeight(e.nativeEvent.layout.height)}
      >
        {carouselHeight > 0 && (
          <Carousel
            ref={carouselRef}
            width={screenWidth}
            height={carouselHeight}
            data={photos}
            defaultIndex={0}
            // The pass runs first to last. A looping carousel spins a full
            // lap to reach a later photo and snaps to a stale index.
            loop={false}
            scrollAnimationDuration={200}
            enabled={false}
            renderItem={({ item }) => (
              <AnnotateCarouselItem
                photo={item}
                activeCatId={activeCatId}
                width={screenWidth}
                height={carouselHeight}
                onConfirm={(box) => handleConfirmBox(box, item.local_id)}
                onNotInPhoto={() => handleNotInPhoto(item.local_id)}
                onForwardSwipe={() => handleForwardSwipe(item.local_id)}
                highlight={ringed}
              />
            )}
          />
        )}

        {/* Over the photos, so only once they are laid out. Before the inset
            crop, so the bubble stays on top of it. */}
        {carouselHeight > 0 && <EdgeBackSwipe onBack={handleBack} />}

        {/* Floating inset crop (#174) — hidden until the first box is
            confirmed for the current cat (activeCatId is null until then).
            Positioned relative to this carousel container, not the screen
            root (#202) — its top-right dock needs to clear topBar's
            counter/remove-button row, not overlap it, and RN Views
            default to position: relative, so top: 0 here already lands
            below topBar without hardcoding its height. */}
        {activeCatId && (
          <InsetCropBubble catId={activeCatId} edge="top-right" />
        )}
      </View>

      {/* #375: "← Previous" is dead on the first photo, and the dots alone
          did not say so. There is no way out to name — this is the first
          photo. */}
      {isFirst && photos.length > 1 && (
        <Text style={styles.disabledReason}>
          {formatCopy(annotateCopy.firstPhoto, { count: photos.length })}
        </Text>
      )}

      {/* Bottom buttons — below carousel, never covered by canvas */}
      <EdgeBackSwipeBar
        testId="edge-back-bottom-bar"
        onBack={handleBack}
        style={styles.actionSwipe}
      >
        <ScrollView
          style={styles.actionScroll}
          contentContainerStyle={styles.bottomBar}
        >
          <ButtonRow width="compact">
            <AppButton
              variant="secondary"
              size="compact"
              onPress={handlePrevPhoto}
              disabled={isFirst}
            >
              {annotateCopy.previous}
            </AppButton>
            <AppButton
              variant="secondary"
              size="compact"
              onPress={() => handleNotInPhoto()}
              accessibilityLabel={annotateCopy.notInPhotoAccessibility}
            >
              {annotateCopy.notInPhoto}
            </AppButton>
            <View
              testID={ringsDone ? 'tutorial-highlight-doneButton' : undefined}
              style={ringsDone && styles.highlightRing}
            >
              <AppButton size="compact" onPress={handleBoxingComplete}>
                {annotateCopy.doneWithCat}
              </AppButton>
            </View>
          </ButtonRow>
          <TextButton
            onPress={() => openManagePhotos({ fromAnnotate: true })}
            tone="muted"
          >
            {submissionCopy.managePhotos.title}
          </TextButton>
        </ScrollView>
      </EdgeBackSwipeBar>

      <TutorialOverlay
        {...tutorial}
        steps={ANNOTATION_TUTORIAL_STEPS}
        onStepShown={setTutorialStep}
      />
    </View>
  )
}
