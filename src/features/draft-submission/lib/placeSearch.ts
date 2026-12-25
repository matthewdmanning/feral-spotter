/**
 * features/draft-submission/lib/placeSearch.ts
 * The app's interface to the `searchPlaces` callable (#612). The Places key
 * and the request shape stay on the server. Nothing returned here is stored.
 */
import { authProvider } from '@/src/features/auth/lib'
import {
  PLACE_SEARCH_TIMEOUT_MS,
  PLACE_SEARCH_URL,
} from '@/src/shared/config/constants'
import { postCallable } from '@/src/shared/lib/callable'
import { withDeadline } from '@/src/shared/lib/deadline'
import type { MapPoint } from '@/src/shared/lib/mapView'

export interface PlaceSuggestion {
  placeId: string
  text: string
}

function call<Result>(data: object, signal: AbortSignal): Promise<Result> {
  const url = PLACE_SEARCH_URL
  if (!url) throw new Error('PLACE_SEARCH_URL is not set')
  return withDeadline(
    PLACE_SEARCH_TIMEOUT_MS,
    () => new Error('Place search timed out'),
    async (aborted) => {
      const token = await authProvider.getToken()
      const { response, body } = await postCallable<Result>(
        url,
        token,
        data,
        aborted,
      )
      if (!response.ok || !body?.result) {
        throw new Error(`Place search responded ${response.status}`)
      }
      return body.result
    },
    { signal },
  )
}

/** Autocomplete for `input`, favoring places near `bias` when given. */
export async function suggestPlaces(
  input: string,
  sessionToken: string,
  bias: MapPoint | null,
  signal: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const { suggestions } = await call<{ suggestions: PlaceSuggestion[] }>(
    { action: 'suggest', input, sessionToken, ...(bias && { bias }) },
    signal,
  )
  return suggestions
}

/** Where a suggestion is. Ends the session that `sessionToken` names. */
export async function locatePlace(
  placeId: string,
  sessionToken: string,
  signal: AbortSignal,
): Promise<MapPoint> {
  const { location } = await call<{ location: MapPoint }>(
    { action: 'locate', placeId, sessionToken },
    signal,
  )
  return location
}
