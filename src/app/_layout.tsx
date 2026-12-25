/**
 * app/_layout.tsx — Root layout.
 * Routes only decide when screens are shown.
 * All providers live in providers/AppProviders.
 *
 * Flow: (home-tabs) → camera (modal) → submission (nested Stack)
 *
 * useUnistyles with Stack is explicitly allowed by Unistyles —
 * react-navigation does not re-render screens on screenOptions changes.
 */

import { reportError } from '@/src/shared/analytics/analytics'
import { navigationCopy } from '@/src/shared/config/text'
import { stackScreenOptions } from '@/src/shared/ui/molecules/stackScreenOptions'
import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import '@/src/shared/config/unistyles'
import { useUIStore } from '@/src/shared/hooks/useUIStore'
import { initializeDraft } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { AppProviders } from '@/src/providers/AppProviders'
import { ErrorBoundary } from '@/src/shared/ui/atoms/ErrorBoundary'
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular'
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium'
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold'
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold'
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold'
import { useFonts } from '@expo-google-fonts/nunito/useFonts'
import NetInfo from '@react-native-community/netinfo'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { useUnistyles } from 'react-native-unistyles'

// Hold the splash until Nunito loads, so the first frame does not draw in
// the system font and then jump. Keys are the `theme.fonts` family names.
SplashScreen.preventAutoHideAsync().catch(() => {})

// Also catches render crashes in the providers, above their own boundary.
export default function RootLayout() {
  return (
    <ErrorBoundary>
      <RootNavigator />
    </ErrorBoundary>
  )
}

function RootNavigator() {
  const { theme } = useUnistyles()
  const organizationsEnabled = useOrganizationsEnabled()
  const setOnlineStatus = useUIStore((s) => s.setOnlineStatus)
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  })
  // A failed load falls back to the system font rather than blocking launch.
  const fontsSettled = fontsLoaded || fontError !== null

  useEffect(() => {
    const unsub = NetInfo.addEventListener((s) =>
      setOnlineStatus(s.isConnected ?? false),
    )
    return () => unsub()
  }, [setOnlineStatus])

  useEffect(() => {
    void initializeDraft().catch((error) => {
      reportError('Could not restore the draft at start-up', error)
    })
  }, [])

  useEffect(() => {
    if (fontsSettled) SplashScreen.hideAsync().catch(() => {})
  }, [fontsSettled])

  if (!fontsSettled) return null

  return (
    <AppProviders>
      <Stack screenOptions={stackScreenOptions(theme)}>
        {/* Tab group — headerShown false; each tab manages its own header */}
        <Stack.Screen name="(home-tabs)" options={{ headerShown: false }} />

        {/* Non-tab flows */}
        {/* Read-only past Sighting, from a Reports card or map pin */}
        <Stack.Screen
          name="sighting/[id]"
          options={{ title: navigationCopy.sighting }}
        />
        {/* Settings pages, opened from the Settings tab */}
        <Stack.Screen
          name="settings/account"
          options={{ title: navigationCopy.settingsAccount }}
        />
        <Stack.Screen
          name="settings/privacy"
          options={{ title: navigationCopy.settingsPrivacy }}
        />
        <Stack.Screen
          name="settings/preferences"
          options={{ title: navigationCopy.settingsPreferences }}
        />
        <Stack.Screen
          name="intro-flow"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="sign-in"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="register"
          options={{ title: navigationCopy.createAccount }}
        />
        <Stack.Screen
          name="account-name"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="email-opt-in"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="analytics-consent"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="consent"
          options={{
            title: navigationCopy.consent,
            gestureEnabled: false,
            headerBackVisible: false,
          }}
        />
        <Stack.Screen
          name="data-agreement"
          options={{ title: navigationCopy.agreement }}
        />

        <Stack.Screen
          name="camera"
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
            headerShown: false,
            gestureEnabled: true,
          }}
        />

        {/* Organization Sharing sits above the tabs, so Back from a Sighting
            returns to it. Only while the feature is on. */}
        <Stack.Protected guard={organizationsEnabled}>
          <Stack.Screen
            name="organization-sharing"
            options={{ title: navigationCopy.organizationSharing }}
          />
        </Stack.Protected>

        {/* Submission nested Stack owns its own headers */}
        <Stack.Screen name="submission" options={{ headerShown: false }} />
      </Stack>
    </AppProviders>
  )
}
