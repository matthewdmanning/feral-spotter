import { authCopy } from '@/src/shared/config/text'
import { useState } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useUnistyles } from 'react-native-unistyles'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { useEmailLinkCompletion } from '@/src/features/auth/hooks/useEmailLinkCompletion'
import { MEMBER_NAME_MAX_LENGTH } from '@/functions/src/organizations/membership/domain'
import { styles } from './index.styles'

/**
 * The page an email sign-in link opens (#400). One message at a time:
 * completing, asking for the address, a mismatch, a link that no longer
 * works, a failed attempt, or a new account's name.
 */
export default function EmailLinkScreen() {
  const { link } = useLocalSearchParams<{ link?: string }>()
  const flow = useEmailLinkCompletion(
    typeof link === 'string' ? link : undefined,
  )
  const { theme } = useUnistyles()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')

  // Home runs the consent and sign-in gate.
  if (flow.phase === 'consentFirst') return <Redirect href="/" />

  const leaveLabel = flow.wasSignedIn
    ? authCopy.emailLinkBackToSettings
    : authCopy.emailLinkGoToSignIn

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <AmbientBackground />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {flow.phase === 'completing' ? (
          <>
            <Text style={styles.title}>
              {authCopy.emailLinkCompletingTitle}
            </Text>
            <ActivityIndicator color={theme.colors.accent} size="large" />
          </>
        ) : null}

        {flow.phase === 'needsEmail' ? (
          <>
            <Text style={styles.title}>
              {authCopy.emailLinkNeedsEmailTitle}
            </Text>
            <Text style={styles.body}>{authCopy.emailLinkNeedsEmailBody}</Text>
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
            </View>
            <AppButton
              onPress={() => flow.submitEmail(email)}
              loading={flow.busy}
            >
              {authCopy.emailLinkContinue}
            </AppButton>
          </>
        ) : null}

        {flow.phase === 'mismatch' ? (
          <>
            <Text style={styles.title}>{authCopy.emailLinkMismatchTitle}</Text>
            <Text style={styles.body}>{authCopy.emailLinkMismatchBody}</Text>
            <View style={styles.actions}>
              <AppButton onPress={flow.tryAnotherAddress}>
                {authCopy.emailLinkTryAnotherAddress}
              </AppButton>
              <AppButton variant="secondary" onPress={flow.leave}>
                {leaveLabel}
              </AppButton>
            </View>
          </>
        ) : null}

        {flow.phase === 'invalid' ? (
          <>
            <Text style={styles.title}>{authCopy.emailLinkInvalidTitle}</Text>
            <Text style={styles.body}>{authCopy.emailLinkInvalidBody}</Text>
            <AppButton onPress={flow.leave}>{leaveLabel}</AppButton>
          </>
        ) : null}

        {flow.phase === 'failed' ? (
          <>
            <Text style={styles.title}>{authCopy.emailLinkFailedTitle}</Text>
            <Text style={styles.body}>{authCopy.emailLinkFailedBody}</Text>
            <View style={styles.actions}>
              <AppButton onPress={flow.retry}>
                {authCopy.emailLinkTryAgain}
              </AppButton>
              <AppButton variant="secondary" onPress={flow.leave}>
                {leaveLabel}
              </AppButton>
            </View>
          </>
        ) : null}

        {flow.phase === 'name' ? (
          <>
            <Text style={styles.title}>{authCopy.emailLinkNameTitle}</Text>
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
            <AppButton
              onPress={() => void flow.submitName(name)}
              loading={flow.busy}
            >
              {authCopy.emailLinkContinue}
            </AppButton>
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
