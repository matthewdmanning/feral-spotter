import { authCopy } from '@/src/shared/config/text'
import { useState } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import { View } from 'react-native'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { useBackHandler } from '@/src/shared/hooks/useBackHandler'
import { useAccountName } from '@/src/features/auth/hooks/useAccountName'
import { MEMBER_NAME_MAX_LENGTH } from '@/functions/src/organizations/membership/domain'
import { styles } from './index.styles'

// The step has no back path (first-run-flow-order): Continue is the only way
// on. Android's hardware Back would otherwise leave the account nameless.
const stayOnStep = () => true

/**
 * Asks a signed-in account for its name when it has none, such as an Apple
 * account that did not return one. A step of the
 * first-run chain, resumed like the consent steps.
 */
export default function AccountNameScreen() {
  const { busy, submitName } = useAccountName()
  const [name, setName] = useState('')
  useBackHandler(stayOnStep)

  return (
    <KeyboardScreen style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{authCopy.accountNameTitle}</Text>
      <View style={styles.fields}>
        <TextField
          value={name}
          onChangeText={setName}
          placeholder={authCopy.name}
          autoComplete="name"
          autoCapitalize="words"
          maxLength={MEMBER_NAME_MAX_LENGTH}
          accessibilityLabel={authCopy.name}
        />
      </View>
      <AppButton onPress={() => void submitName(name)} loading={busy}>
        {authCopy.accountNameContinue}
      </AppButton>
    </KeyboardScreen>
  )
}
