import { authCopy, commonCopy, formatCopy } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import { View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { useSignIn } from '@/src/features/auth/hooks/useSignIn'
import {
  FEDERATED_PROVIDERS,
  isFederatedProviderReleased,
} from '@/src/features/auth/lib/authProviders'
import { styles } from './index.styles'

export default function SignInScreen() {
  const {
    email,
    setEmail,
    password,
    setPassword,
    busy,
    signInWithEmail: handleEmailSignIn,
    signInWith: handleFederated,
  } = useSignIn()

  return (
    <KeyboardScreen style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{commonCopy.brand}</Text>
      <Text style={styles.subtitle}>{authCopy.signInSubtitle}</Text>

      <View style={styles.fields}>
        <TextField
          value={email}
          onChangeText={setEmail}
          placeholder={authCopy.email}
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          accessibilityLabel={authCopy.email}
        />
        <TextField
          value={password}
          onChangeText={setPassword}
          placeholder={authCopy.password}
          secureTextEntry
          accessibilityLabel={authCopy.password}
        />
      </View>

      <View style={styles.button}>
        <AppButton
          onPress={handleEmailSignIn}
          loading={busy}
          accessibilityLabel={authCopy.signIn}
        >
          {authCopy.signIn}
        </AppButton>
      </View>

      <View style={styles.registerRow}>
        <Text style={styles.registerText}>{authCopy.noAccount} </Text>
        <TextButton
          onPress={() => router.push('/register')}
          accessibilityRole="link"
        >
          {authCopy.createOne}
        </TextButton>
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>{authCopy.divider}</Text>
        <View style={styles.dividerLine} />
      </View>

      {FEDERATED_PROVIDERS.map((provider) => {
        const released = isFederatedProviderReleased(provider)
        return (
          <View key={provider.id} style={styles.providerButton}>
            <AppButton
              variant="secondary"
              disabled={!released || busy}
              onPress={() => handleFederated(provider.id)}
              accessibilityLabel={provider.label}
            >
              {released
                ? provider.label
                : formatCopy(authCopy.comingSoonTemplate, {
                    provider: provider.label,
                  })}
            </AppButton>
          </View>
        )
      })}
    </KeyboardScreen>
  )
}
