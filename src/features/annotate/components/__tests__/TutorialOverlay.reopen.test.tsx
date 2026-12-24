import { render, screen, userEvent } from '@testing-library/react-native'
import {
  TutorialOverlay,
  type TutorialStep,
} from '@/src/features/annotate/components/TutorialOverlay'

/** A shorter steps array must not leave the overlay indexed past its end. */

const step = (n: number): TutorialStep => ({
  id: `s${n}`,
  title: `Step ${n}`,
  body: `Body ${n}`,
  primaryLabel: `Next ${n}`,
  highlight: [],
})
const handlers = {
  onShow: jest.fn(),
  onStepCompleted: jest.fn(),
  onSkip: jest.fn(),
  onComplete: jest.fn(),
}

it('stays on a real step when the steps array shrinks', async () => {
  const { rerender } = await render(
    <TutorialOverlay open steps={[step(1), step(2)]} {...handlers} />,
  )
  await userEvent.press(screen.getByText('Next 1'))
  await rerender(<TutorialOverlay open steps={[step(1)]} {...handlers} />)
  expect(screen.getByText('Step 1')).toBeTruthy()
})
