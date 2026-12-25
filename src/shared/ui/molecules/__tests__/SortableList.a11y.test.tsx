import { fireEvent, render, screen } from '@testing-library/react-native'
import React from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import { SortableList } from '@/src/shared/ui/molecules/SortableList'

// A screen reader cannot drag: without these actions, rows never move.
it.each([
  ['increment', 'b', ['b', 'a', 'c']],
  ['decrement', 'b', ['a', 'c', 'b']],
  ['increment', 'a', null],
])('%s on row %s reorders to %j', async (actionName, row, order) => {
  const onReorder = jest.fn()
  await render(
    <SortableList
      data={['a', 'b', 'c']}
      keyOf={(item) => item}
      renderItem={(item) => <Text>{item}</Text>}
      handleLabel={(item) => `Move ${item}`}
      onReorder={onReorder}
    />,
  )

  await fireEvent(screen.getByLabelText(`Move ${row}`), 'accessibilityAction', {
    nativeEvent: { actionName },
  })

  if (order) expect(onReorder).toHaveBeenCalledWith(order)
  else expect(onReorder).not.toHaveBeenCalled()
})
