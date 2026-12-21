import { commonCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import type { ReactNode } from 'react'
import { styles } from './settingsPage.styles'

/**
 * A warning step of a deletion guard (#433, #537): paragraphs, an optional
 * choice, then Cancel and a danger confirm.
 */
export function DeletionWarningDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  children,
}: {
  title: string
  body: readonly string[]
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  /** A choice drawn under the paragraphs. */
  children?: ReactNode
}) {
  return (
    <DialogShell title={title} onRequestClose={onCancel}>
      {body.map((paragraph) => (
        <Text key={paragraph} style={styles.dialogBody}>
          {paragraph}
        </Text>
      ))}
      {children}
      <ButtonRow>
        <AppButton variant="secondary" onPress={onCancel}>
          {commonCopy.cancel}
        </AppButton>
        <AppButton variant="danger" onPress={onConfirm}>
          {confirmLabel}
        </AppButton>
      </ButtonRow>
    </DialogShell>
  )
}
