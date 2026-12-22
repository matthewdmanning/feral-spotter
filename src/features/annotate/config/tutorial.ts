/**
 * features/annotate/config/tutorial.ts
 * Step content for the annotation tutorial overlay.
 * Copy lives in shared/config/text.ts. It is draft — see docs/planning/2026-07-14-annotation-tutorial-spec.md.
 */

import { tutorialCopy } from '@/src/shared/config/text'
import type { TutorialStep } from '@/src/shared/types/Tutorial'

export const ANNOTATION_TUTORIAL_STEPS: TutorialStep[] = (
  ['welcome', 'frame', 'adjust', 'confirm', 'done'] as const
).map((id) => ({ id, ...tutorialCopy[id] }))
