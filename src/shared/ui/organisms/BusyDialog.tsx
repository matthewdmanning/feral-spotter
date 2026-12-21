/**
 * shared/ui/organisms/BusyDialog.tsx
 * A dialog that only says work is running: a title and a spinner. Back and
 * a tap outside do nothing, so the work cannot be left half done.
 */

import { ActivityIndicator } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'

const ignore = () => undefined

export function BusyDialog({ title }: { title: string }) {
  const { theme } = useUnistyles()
  return (
    <DialogShell title={title} onRequestClose={ignore}>
      <ActivityIndicator
        color={theme.colors.accent}
        accessibilityLabel={title}
      />
    </DialogShell>
  )
}
