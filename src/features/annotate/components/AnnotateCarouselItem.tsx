/**
 * features/annotate/components/AnnotateCarouselItem.tsx
 *
 * Single slide in the annotation carousel.
 *
 * The crop target is a center-anchored crosshair the user can reshape: pinch/
 * pan/double-tap the photo underneath it to position and zoom (unchanged),
 * or drag one of the four edge handles to change its aspect ratio (#286).
 * Long-press the center dot (or tap Confirm) to save the framing and advance;
 * drag from the dot to pan the photo (#585) — see useBoundingBoxFrame for the gesture + coordinate-transform logic.
 *
 * Persisting the confirmed box is the caller's job (useActiveCatFlow), not
 * this component's — under the annotate-first flow the first confirmed box
 * of a pass is what mints the cat id, so this item can't own that write.
 */

import { annotateCopy, commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import {
  A11Y_RESIZE_STEP,
  DOT_HITBOX_SIZE,
  HANDLE_HITBOX_SIZE,
  HANDLE_INSET,
  HOLD_DOT_PULSE_OPACITY,
  HOLD_DOT_PULSE_SCALE,
} from '@/src/features/annotate/config/boundingBoxFrame'
import { useBoundingBoxFrame } from '@/src/features/annotate/hooks/useBoundingBoxFrame'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { containFit } from '@/src/shared/lib/geometry/cropProjection'
import { previousCatBoxes } from '@/src/features/annotate/lib/previousBoxes'
import type { BoundingBox } from '@/src/shared/types/BoundingBox'
import type { SubmissionPhoto } from '@/src/shared/types'
import type { TutorialTarget } from '@/src/shared/types/Tutorial'
import { useState } from 'react'
import { View } from 'react-native'
import { Image } from 'expo-image'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './AnnotateCarouselItem.styles'

type BoxInput = Omit<BoundingBox, 'id' | 'cat_id' | 'photo_local_id'>

interface AnnotateCarouselItemProps {
  photo: SubmissionPhoto
  /** The cat currently being discovered, or null before the pass's first box */
  activeCatId: string | null
  /** Width of the carousel slide (= screen width) */
  width: number
  /** Height of the carousel slide (= available height between top bar and buttons) */
  height: number
  /** Called with the confirmed frame — caller persists it and advances */
  onConfirm: (box: BoxInput) => void
  /** Called when the photo crosses the zoomed-in threshold (box-annotation-crop-frame.md: the carousel itself never swipes) */
  onZoomChange?: (zoomedIn: boolean) => void
  /** Called on a fast upward flick of the photo (#204) — same effect as the Not in Photo button */
  onNotInPhoto?: () => void
  /** Called on a fast right-to-left swipe of the photo (#603) */
  onForwardSwipe?: () => void
  /** Controls the Tutorial's current step rings (#601) */
  highlight?: TutorialTarget[]
}

const RESIZE_ACTIONS = [
  { name: 'increment', label: annotateCopy.growBox },
  { name: 'decrement', label: annotateCopy.shrinkBox },
]

export function AnnotateCarouselItem({
  photo,
  activeCatId,
  width,
  height,
  onConfirm,
  onZoomChange,
  onNotInPhoto,
  onForwardSwipe,
  highlight = [],
}: AnnotateCarouselItemProps) {
  const { theme } = useUnistyles()
  const ringId = (target: TutorialTarget) =>
    highlight.includes(target) ? `tutorial-highlight-${target}` : undefined
  const getBoxes = useBoundingBoxStore((s) => s.getBoxes)
  const boxes = useBoundingBoxStore((s) => s.boxes)
  const catColors = useBoundingBoxStore((s) => s.catColors)
  const savedCats = useSubmissionStore((s) => s.cats)

  const savedBox = activeCatId
    ? getBoxes(activeCatId, photo.local_id)[0]
    : undefined
  const [natural, setNatural] = useState({ w: 0, h: 0 })

  // Boxes of the cats already recorded, each in its cat's own color.
  const previousBoxes = previousCatBoxes(
    savedCats.map((cat) => cat.local_id),
    activeCatId,
    photo.local_id,
    boxes,
    catColors,
  )
  // The photo sits contain-fit in the canvas; normalised boxes map onto that
  // rect. Nothing to place until the image reports its size.
  const fitted = natural.w > 0 && natural.h > 0
  const {
    baseScale: fit,
    baseOffsetX: fitX,
    baseOffsetY: fitY,
  } = fitted
    ? containFit({
        canvasWidth: width,
        canvasHeight: height,
        imgNaturalWidth: natural.w,
        imgNaturalHeight: natural.h,
      })
    : { baseScale: 0, baseOffsetX: 0, baseOffsetY: 0 }
  const fitW = natural.w * fit
  const fitH = natural.h * fit

  const {
    photoGesture,
    dotGesture,
    leftHandleGesture,
    rightHandleGesture,
    topHandleGesture,
    bottomHandleGesture,
    userScale,
    userTranslateX,
    userTranslateY,
    boxHalfWidth,
    boxHalfHeight,
    holdProgress,
    confirmNow,
    resizeBy,
  } = useBoundingBoxFrame({
    canvasWidth: width,
    canvasHeight: height,
    imgNaturalWidth: natural.w,
    imgNaturalHeight: natural.h,
    initialBox: savedBox,
    onConfirm,
    onZoomChange,
    // handleNotInPhoto mints a catId itself when absent (#203), so the
    // gesture no longer needs an activeCatId gate — matches the button,
    // which dropped its disabled={!activeCatId} for the same reason.
    onNotInPhoto,
    onForwardSwipe,
  })

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: userTranslateX.value },
      { translateY: userTranslateY.value },
      { scale: userScale.value },
    ],
  }))

  const dotStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(
          holdProgress.value,
          [0, 1],
          [1, HOLD_DOT_PULSE_SCALE],
        ),
      },
    ],
    opacity: interpolate(
      holdProgress.value,
      [0, 1],
      [1, HOLD_DOT_PULSE_OPACITY],
    ),
  }))

  // Centers the crosshair lines on the canvas midpoint.
  const crosshairHalf = theme.cropFrame.crosshairThickness / 2

  // Box is center-anchored: its screen rect and crosshair both track the
  // live boxHalfWidth/boxHalfHeight shared values as handles are dragged.
  const boxStyle = useAnimatedStyle(() => ({
    left: width / 2 - boxHalfWidth.value,
    top: height / 2 - boxHalfHeight.value,
    width: boxHalfWidth.value * 2,
    height: boxHalfHeight.value * 2,
  }))

  const crosshairHStyle = useAnimatedStyle(() => ({
    left: width / 2 - boxHalfWidth.value,
    top: height / 2 - crosshairHalf,
    width: boxHalfWidth.value * 2,
  }))

  const crosshairVStyle = useAnimatedStyle(() => ({
    left: width / 2 - crosshairHalf,
    top: height / 2 - boxHalfHeight.value,
    height: boxHalfHeight.value * 2,
  }))

  const leftHandleStyle = useAnimatedStyle(() => ({
    left:
      width / 2 - boxHalfWidth.value + HANDLE_INSET - HANDLE_HITBOX_SIZE / 2,
    top: height / 2 - HANDLE_HITBOX_SIZE / 2,
  }))
  const rightHandleStyle = useAnimatedStyle(() => ({
    left:
      width / 2 + boxHalfWidth.value - HANDLE_INSET - HANDLE_HITBOX_SIZE / 2,
    top: height / 2 - HANDLE_HITBOX_SIZE / 2,
  }))
  const topHandleStyle = useAnimatedStyle(() => ({
    left: width / 2 - HANDLE_HITBOX_SIZE / 2,
    top:
      height / 2 - boxHalfHeight.value + HANDLE_INSET - HANDLE_HITBOX_SIZE / 2,
  }))
  const bottomHandleStyle = useAnimatedStyle(() => ({
    left: width / 2 - HANDLE_HITBOX_SIZE / 2,
    top:
      height / 2 + boxHalfHeight.value - HANDLE_INSET - HANDLE_HITBOX_SIZE / 2,
  }))

  // Edge handles — single-finger drag reshapes the box's aspect ratio (#286).
  const handles = [
    {
      label: annotateCopy.resizeLeft,
      axis: 'width' as const,
      gesture: leftHandleGesture,
      style: leftHandleStyle,
      barStyle: styles.handleBarVertical,
    },
    {
      label: annotateCopy.resizeRight,
      axis: 'width' as const,
      gesture: rightHandleGesture,
      style: rightHandleStyle,
      barStyle: styles.handleBarVertical,
    },
    {
      label: annotateCopy.resizeTop,
      axis: 'height' as const,
      gesture: topHandleGesture,
      style: topHandleStyle,
      barStyle: styles.handleBarHorizontal,
    },
    {
      label: annotateCopy.resizeBottom,
      axis: 'height' as const,
      gesture: bottomHandleGesture,
      style: bottomHandleStyle,
      barStyle: styles.handleBarHorizontal,
    },
  ]

  // width/height are runtime props — cannot be static stylesheet values
  return (
    <View style={{ width, height }}>
      {/* Photo: pinch/pan/double-tap to frame */}
      <GestureDetector gesture={photoGesture}>
        <View style={styles.photoLayer}>
          <Animated.View style={[styles.imageLayer, imageStyle]}>
            <Image
              source={{ uri: photo.uri }}
              cachePolicy="memory-disk"
              style={{ width, height }}
              contentFit="contain"
              // Full resolution, so a zoomed-in cat stays sharp (#602).
              allowDownscaling={false}
              onLoad={(e) =>
                setNatural({ w: e.source.width, h: e.source.height })
              }
              accessibilityLabel={annotateCopy.photo}
            />
            {previousBoxes.map(({ box, colorSlot }) => (
              <View
                key={box.id}
                pointerEvents="none"
                style={[
                  styles.previousBox,
                  {
                    borderColor:
                      (colorSlot !== undefined &&
                        theme.catPalette[colorSlot]) ||
                      theme.colors.muted,
                    left: fitX + box.lowerLeftX * fitW,
                    top: fitY + box.upperRightY * fitH,
                    width: (box.upperRightX - box.lowerLeftX) * fitW,
                    height: (box.lowerLeftY - box.upperRightY) * fitH,
                  },
                ]}
              />
            ))}
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Center-anchored box crosshair — resizes as handles are dragged */}
      <Animated.View
        pointerEvents="none"
        testID={ringId('box')}
        style={[
          styles.box,
          highlight.includes('box') && styles.highlightRing,
          boxStyle,
        ]}
      />
      {highlight.includes('photo') && (
        <View
          pointerEvents="none"
          testID={ringId('photo')}
          style={styles.highlightInset}
        />
      )}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.crosshairLine,
          styles.crosshairLineHorizontal,
          crosshairHStyle,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.crosshairLine,
          styles.crosshairLineVertical,
          crosshairVStyle,
        ]}
      />

      {/* Edge handles — single-finger drag reshapes the box's aspect ratio (#286) */}
      {handles.map((handle) => (
        <GestureDetector key={handle.label} gesture={handle.gesture}>
          <Animated.View
            testID={ringId('handle')}
            style={[
              styles.handleTouchArea,
              { width: HANDLE_HITBOX_SIZE, height: HANDLE_HITBOX_SIZE },
              highlight.includes('handle') && [
                styles.round,
                styles.highlightRing,
              ],
              handle.style,
            ]}
            // Dragging is the only gesture, so screen readers get an
            // adjustable control instead: swipe up or down to grow or shrink.
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={handle.label}
            accessibilityActions={RESIZE_ACTIONS}
            onAccessibilityAction={(event) =>
              resizeBy(
                handle.axis,
                event.nativeEvent.actionName === 'increment'
                  ? A11Y_RESIZE_STEP
                  : -A11Y_RESIZE_STEP,
              )
            }
          >
            <View style={[styles.handleBar, handle.barStyle]} />
          </Animated.View>
        </GestureDetector>
      ))}

      {/* Center dot — long-press to confirm, drag to pan */}
      <GestureDetector gesture={dotGesture}>
        <View
          testID={ringId('dot')}
          style={[
            styles.dotTouchArea,
            {
              left: width / 2 - DOT_HITBOX_SIZE / 2,
              top: height / 2 - DOT_HITBOX_SIZE / 2,
              width: DOT_HITBOX_SIZE,
              height: DOT_HITBOX_SIZE,
            },
            highlight.includes('dot') && [styles.round, styles.highlightRing],
          ]}
        >
          <Animated.View style={[styles.dot, dotStyle]} />
        </View>
      </GestureDetector>

      {/* Confirm button — same effect as holding the dot */}
      <View style={styles.confirmWrap}>
        <AppButton onPress={confirmNow} size="compact">
          {commonCopy.confirm}
        </AppButton>
      </View>
    </View>
  )
}
