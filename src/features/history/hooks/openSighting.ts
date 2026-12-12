/**
 * features/history/hooks/openSighting.ts
 * Follows a Sighting route from a card or a pin. The route itself is the
 * pure rule in history/lib (sightingRoute).
 */

import type { SightingRoute } from '@/src/features/history/lib/history'
import { router } from 'expo-router'

export function openSighting(route: SightingRoute): void {
  if (route.method === 'navigate') router.navigate(route.href)
  else router.push(route.href)
}
