/**
 * features/annotate/config/tutorial.ts
 * Step content for the annotation tutorial overlay, and the controls each
 * step rings on the annotate screen.
 * Copy lives in shared/config/text.ts. It is draft — see docs/planning/grilling/2026-07-14-annotation-tutorial-spec.md.
 */

import { tutorialCopy } from '@/src/shared/config/text'
import type { TutorialStep, TutorialTarget } from '@/src/shared/types/Tutorial'

const STEPS: [keyof typeof tutorialCopy, TutorialTarget[]][] = [
  ['welcome', ['box']],
  ['frame', ['photo']],
  ['adjust', ['handle']],
  ['confirm', ['dot', 'doneButton']],
  ['done', ['doneButton']],
]

export const ANNOTATION_TUTORIAL_STEPS: TutorialStep[] = STEPS.map(
  ([id, highlight]) => ({ id, highlight, ...tutorialCopy[id] }),
)
