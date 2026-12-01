import { render, screen } from '@testing-library/react-native'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'

test('long action labels wrap instead of truncating', async () => {
  const label = `Revoke all access for ${'Neighborhood rescue '.repeat(8)}`
  await render(<TextButton onPress={jest.fn()}>{label}</TextButton>)

  expect(screen.getByText(label).props.numberOfLines).toBeUndefined()
})
