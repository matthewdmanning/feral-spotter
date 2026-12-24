/**
 * Submission Layout — nested Stack
 * Linear flow: create → cats
 * annotate: fullScreenModal (opened from cats)
 */

import { navigationCopy, submissionCopy } from '@/src/shared/config/text'
import { stackScreenOptions } from '@/src/shared/ui/molecules/stackScreenOptions'
import { ErrorBoundary } from '@/src/shared/ui/atoms/ErrorBoundary'
import {
  GoHomeGate,
  RestoreFailedGate,
} from '@/src/shared/ui/molecules/GateScreen'
import { catListTitle } from '@/src/features/draft-submission/hooks/catPass'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { Stack } from 'expo-router'
import { useUnistyles } from 'react-native-unistyles'

const STEPS = ['create', 'cats'] as const

// Cat List's title follows its params (catListTitle).
const STEP_TITLES = { cats: navigationCopy.catObservations }

export default function SubmissionLayout() {
  // useUnistyles with Stack is explicitly allowed — react-navigation
  // does not re-render screens on style prop changes.
  const { theme } = useUnistyles()

  const phase = useDraftStartupStore((s) => s.phase)
  if (phase !== 'ready') {
    return phase === 'error' ? (
      <RestoreFailedGate />
    ) : (
      <GoHomeGate title={navigationCopy.preparingSighting} />
    )
  }

  return (
    <ErrorBoundary>
      <Stack screenOptions={stackScreenOptions(theme)}>
        {STEPS.map((step) => (
          <Stack.Screen
            key={step}
            name={step}
            options={({ route }) => ({
              title:
                step === 'create'
                  ? catListTitle(route.params)
                  : STEP_TITLES[step],
              headerBackTitle: '',
              // Sighting Details (#156) has its own bottom action instead
              // of a back path — header back and swipe-back are disabled for
              // this screen only; the rest of the stack keeps its defaults.
              ...(step === 'create' && {
                headerBackVisible: false,
                gestureEnabled: false,
              }),
            })}
          />
        ))}

        {/* Left by its Done button, which picks the next screen (#610). */}
        <Stack.Screen
          name="photos"
          options={{
            title: submissionCopy.managePhotos.title,
            headerBackVisible: false,
            gestureEnabled: false,
          }}
        />

        <Stack.Screen
          name="annotate"
          options={{
            title: navigationCopy.locateCat,
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
            headerShown: false,
            gestureEnabled: false,
          }}
        />

        <Stack.Screen
          name="location-picker"
          options={{
            title: navigationCopy.pickLocation,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack>
    </ErrorBoundary>
  )
}
