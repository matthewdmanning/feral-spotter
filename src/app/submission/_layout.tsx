/**
 * Submission Layout — nested Stack
 * Linear flow: create → cats
 * annotate: fullScreenModal (opened from cats)
 */

import { navigationCopy } from '@/src/shared/config/text'
import { stackScreenOptions } from '@/src/shared/ui/molecules/stackScreenOptions'
import { ErrorBoundary } from '@/src/shared/ui/atoms/ErrorBoundary'
import {
  GoHomeGate,
  RestoreFailedGate,
} from '@/src/shared/ui/molecules/GateScreen'
import { useDraftStartupStore } from '@/src/features/draft-submission/hooks/useDraftStartupStore'
import { Stack } from 'expo-router'
import { useUnistyles } from 'react-native-unistyles'

const STEPS = ['create', 'cats'] as const
type Step = (typeof STEPS)[number]

const STEP_TITLES: Record<Step, string> = {
  create: navigationCopy.submissionDetails,
  cats: navigationCopy.catObservations,
}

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
            options={{
              title: STEP_TITLES[step],
              headerBackTitle: '',
              // Submission Details (#156) has its own bottom action instead
              // of a back path — header back and swipe-back are disabled for
              // this screen only; the rest of the stack keeps its defaults.
              ...(step === 'create' && {
                headerBackVisible: false,
                gestureEnabled: false,
              }),
            }}
          />
        ))}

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
