import { authCopy, navigationCopy } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import { View } from 'react-native'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { useRegistration } from '@/src/features/auth/hooks/useRegistration'
import { MEMBER_NAME_MAX_LENGTH } from '@/functions/src/organizations/membership/domain'
import { styles } from './index.styles'

export default function RegisterScreen() {
  const {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    confirm,
    setConfirm,
    busy,
    register: handleRegister,
  } = useRegistration()

  return (
    <KeyboardScreen style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{authCopy.registrationTitle}</Text>
      <Text style={styles.subtitle}>{authCopy.registrationSubtitle}</Text>

      <View style={styles.fields}>
        <TextField
          value={name}
          onChangeText={setName}
          label={authCopy.name}
          autoComplete="name"
          autoCapitalize="words"
          maxLength={MEMBER_NAME_MAX_LENGTH}
        />
        <TextField
          value={email}
          onChangeText={setEmail}
          label={authCopy.email}
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
        />
        <TextField
          value={password}
          onChangeText={setPassword}
          label={authCopy.password}
          secureTextEntry
          autoComplete="new-password"
        />
        <TextField
          value={confirm}
          onChangeText={setConfirm}
          label={authCopy.confirmPassword}
          secureTextEntry
          autoComplete="new-password"
        />
      </View>

      <View style={styles.button}>
        <AppButton
          onPress={handleRegister}
          loading={busy}
          accessibilityLabel={navigationCopy.createAccount}
        >
          {navigationCopy.createAccount}
        </AppButton>
      </View>
    </KeyboardScreen>
  )
}
