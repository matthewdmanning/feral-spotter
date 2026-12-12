/**
 * app/(home-tabs)/organizations/_layout.tsx
 * The Organizations tab's own Stack: memberships, then an organization, its
 * members and its shared Sightings, all inside the tab. Routes exist only
 * while the Organizations feature is on; the tab is hidden otherwise.
 */

import { useOrganizationsEnabled } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { organizationCopy } from '@/src/shared/config/text'
import { stackScreenOptions } from '@/src/shared/ui/molecules/stackScreenOptions'
import { Stack } from 'expo-router'
import { useUnistyles } from 'react-native-unistyles'

export default function OrganizationsLayout() {
  // useUnistyles with Stack is explicitly allowed — react-navigation
  // does not re-render screens on style prop changes.
  const { theme } = useUnistyles()
  const organizationsEnabled = useOrganizationsEnabled()

  return (
    <Stack screenOptions={stackScreenOptions(theme)}>
      <Stack.Protected guard={organizationsEnabled}>
        <Stack.Screen
          name="index"
          options={{ title: organizationCopy.membership.title }}
        />
        <Stack.Screen name="[id]/index" />
        <Stack.Screen name="[id]/members" />
        <Stack.Screen name="[id]/sightings" />
      </Stack.Protected>
    </Stack>
  )
}
