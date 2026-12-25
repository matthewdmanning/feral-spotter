import { render, screen, userEvent } from '@testing-library/react-native'
import { useState } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ProfilePicPicker } from '@/src/features/draft-submission/components/ProfilePicPicker'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { boundingBox } from '@/src/test-utils/boxFixtures'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
}

function Harness({ onSelect }: { onSelect: (id: string) => void }) {
  const [selected, setSelected] = useState<string | undefined>(undefined)
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ProfilePicPicker
        catId="cat-1"
        value={selected}
        onChange={(id) => {
          setSelected(id)
          onSelect(id)
        }}
      />
    </SafeAreaProvider>
  )
}

describe('ProfilePicPicker', () => {
  beforeEach(() => {
    useBoundingBoxStore.getState().clearAll()
    usePhotoStore.setState({
      photos: [
        submissionPhoto({ local_id: 'photo-1', uri: 'file:///one.jpg' }),
        submissionPhoto({ local_id: 'photo-2', uri: 'file:///two.jpg' }),
      ],
      source: 'camera',
      submissionId: 'sub-1',
    })
    useBoundingBoxStore.getState().addBox('cat-1', 'photo-1', boundingBox())
    useBoundingBoxStore.getState().addBox('cat-1', 'photo-2', boundingBox())
  })

  it('maximizes a tapped photo without changing Profile Pic, and changes only via the button', async () => {
    const user = userEvent.setup()
    const onSelect = jest.fn()
    await render(<Harness onSelect={onSelect} />)

    await user.press(screen.getByRole('button', { name: 'View photo 2 of 2' }))

    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.getByText('2 / 2')).toBeOnTheScreen()

    await user.press(screen.getByRole('button', { name: 'Set as Profile Pic' }))

    expect(onSelect).toHaveBeenCalledWith('photo-2')
    expect(screen.getByText('Profile Pic')).toBeOnTheScreen()

    await user.press(screen.getByRole('button', { name: 'Close' }))

    expect(screen.queryByText('2 / 2')).toBeNull()
  })

  it('opens the maximized viewer even when the cat has only one photo', async () => {
    useBoundingBoxStore.getState().clearAll()
    usePhotoStore.setState({
      photos: [
        submissionPhoto({ local_id: 'photo-1', uri: 'file:///one.jpg' }),
      ],
    })
    useBoundingBoxStore.getState().addBox('cat-1', 'photo-1', boundingBox())

    const user = userEvent.setup()
    await render(<Harness onSelect={jest.fn()} />)

    await user.press(screen.getByRole('button', { name: 'View photo 1 of 1' }))

    expect(screen.getByText('1 / 1')).toBeOnTheScreen()
    expect(screen.getByText('Profile Pic')).toBeOnTheScreen()
  })
})
