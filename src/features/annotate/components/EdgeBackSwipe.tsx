/**
 * features/annotate/components/EdgeBackSwipe.tsx
 *
 * The iOS back swipe for Box Annotation (#604): a narrow strip on the left
 * edge of the photo area. React Navigation cannot dismiss a fullScreenModal
 * by gesture, and Android already delivers its own edge swipe as Back.
 *
 * The strip lies over the photo, so a touch on it never reaches the photo
 * pan. It leaves a gap at mid-height, where the left resize handle sits when
 * the box is as wide as the screen.
 */

import {
  EDGE_BACK_SWIPE_ACTIVATE_DISTANCE,
  EDGE_BACK_SWIPE_MAX_DRIFT,
  EDGE_BACK_SWIPE_MIN_DISTANCE,
  HANDLE_HITBOX_SIZE,
} from '@/src/features/annotate/config/boundingBoxFrame'
import { Platform, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { styles } from './EdgeBackSwipe.styles'

export const EDGE_BACK_UPPER_TEST_ID = 'edge-back-upper'
export const EDGE_BACK_LOWER_TEST_ID = 'edge-back-lower'

export function EdgeBackSwipe({ onBack }: { onBack: () => void }) {
  if (Platform.OS !== 'ios') return null

  // One gesture object per detector.
  const createSwipe = (testId: string) =>
    Gesture.Pan()
      .withTestId(testId)
      .runOnJS(true)
      // A positive number: only rightward travel starts it.
      .activeOffsetX(EDGE_BACK_SWIPE_ACTIVATE_DISTANCE)
      .failOffsetY([-EDGE_BACK_SWIPE_MAX_DRIFT, EDGE_BACK_SWIPE_MAX_DRIFT])
      .onEnd((e, success) => {
        if (success && e.translationX >= EDGE_BACK_SWIPE_MIN_DISTANCE) onBack()
      })

  return (
    // Hidden from screen readers: Cancel and Previous do the same.
    <View
      testID="edge-back-swipe"
      pointerEvents="box-none"
      style={styles.edge}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <GestureDetector gesture={createSwipe(EDGE_BACK_UPPER_TEST_ID)}>
        <View style={styles.strip} />
      </GestureDetector>
      <View pointerEvents="none" style={{ height: HANDLE_HITBOX_SIZE }} />
      <GestureDetector gesture={createSwipe(EDGE_BACK_LOWER_TEST_ID)}>
        <View style={styles.strip} />
      </GestureDetector>
    </View>
  )
}
