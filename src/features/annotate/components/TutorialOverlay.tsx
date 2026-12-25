/**
 * features/annotate/components/TutorialOverlay.tsx
 * Step-by-step tutorial card shown over the annotate screen.
 * Steps are passed as data so future tutorials can reuse the component.
 *
 * The overlay does not dim the screen: the host rings the real controls named
 * by the shown step (`onStepShown`), so they must stay visible (#601).
 *
 * Skeleton (first pass): all steps advance via the primary button.
 * TODO(second pass): gesture-validated advancement (draw/adjust/label on a
 * sandboxed sample photo) per docs/planning/grilling/2026-07-14-annotation-tutorial-spec.md.
 */

import { commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Modal, ScrollView, View } from 'react-native'
import { useEffect, useState } from 'react'
import { styles } from './TutorialOverlay.styles'

// ─── Types ────────────────────────────────────────────────────────────────────

import type { TutorialStep } from '@/src/shared/types/Tutorial'
export type { TutorialStep }

interface TutorialOverlayProps {
  open: boolean
  steps: TutorialStep[]
  /** Fired when the overlay becomes visible (analytics start marker) */
  onShow: () => void
  /** The step on screen, or undefined once closed. Must be stable. */
  onStepShown?: (step: TutorialStep | undefined, number: number) => void
  /** Fired once when the user advances past a step (1-based step number) */
  onStepCompleted: (step: number) => void
  /** Fired when the user skips (1-based step number they skipped from) */
  onSkip: (step: number) => void
  /** Fired when the user finishes the last step */
  onComplete: () => void
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TutorialOverlay({
  open,
  steps,
  onShow,
  onStepShown,
  onStepCompleted,
  onSkip,
  onComplete,
}: TutorialOverlayProps) {
  const [rawIndex, setIndex] = useState(0)
  // Reopening starts from step 1: the Modal stays mounted between opens, so
  // the index would otherwise resume where the last run stopped.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setIndex(0)
  }

  // A shorter steps array must not index past its end.
  const index = Math.min(rawIndex, steps.length - 1)
  const step = steps[index]
  useEffect(() => {
    onStepShown?.(open ? step : undefined, index + 1)
  }, [open, step, index, onStepShown])

  if (!step) return null
  const isLast = index === steps.length - 1
  // The card takes the end of the screen away from the ringed controls.
  const atTop = step.highlight.includes('doneButton')

  const handlePrimary = () => {
    onStepCompleted(index + 1)
    if (isLast) {
      onComplete()
    } else {
      setIndex(index + 1)
    }
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onShow={onShow}
      onRequestClose={() => onSkip(index + 1)}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.backdrop, atTop && styles.backdropTop]}>
        <View style={styles.card}>
          {/* Scrolls at the largest font size instead of running off screen. */}
          <ScrollView
            style={styles.cardScroll}
            contentContainerStyle={styles.cardContent}
          >
            <View style={styles.header}>
              <Text style={styles.counter}>
                {index + 1} / {steps.length}
              </Text>
              <TextButton onPress={() => onSkip(index + 1)} tone="muted">
                {commonCopy.skip}
              </TextButton>
            </View>
            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.body}>{step.body}</Text>
            <AppButton onPress={handlePrimary}>{step.primaryLabel}</AppButton>
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}
