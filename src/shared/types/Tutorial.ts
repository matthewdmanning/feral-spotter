/** A control on the annotate screen that a tutorial step points at. */
export type TutorialTarget = 'box' | 'photo' | 'handle' | 'dot' | 'doneButton'

/** One step of the annotation tutorial overlay (config/tutorial.ts). */
export interface TutorialStep {
  id: string
  title: string
  body: string
  /** Label for the primary (advance) button on this step */
  primaryLabel: string
  /** The real controls ringed while this step shows (#601) */
  highlight: TutorialTarget[]
}
