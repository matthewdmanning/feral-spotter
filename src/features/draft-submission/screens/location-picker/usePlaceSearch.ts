/**
 * features/draft-submission/screens/location-picker/usePlaceSearch.ts
 * The search field's state: debounced Autocomplete, one session token from the
 * first request to the chosen place, and stale answers dropped.
 */
import { captureHandledError } from '@/src/shared/analytics/analytics'
import {
  locatePlace,
  suggestPlaces,
  type PlaceSuggestion,
} from '@/src/features/draft-submission/lib/placeSearch'
import {
  PLACE_SEARCH_DEBOUNCE_MS,
  PLACE_SEARCH_MIN_CHARS,
} from '@/src/shared/config/constants'
import type { MapPoint } from '@/src/shared/lib/mapView'
import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Keyboard } from 'react-native'

export type PlaceSearchStatus = 'idle' | 'searching' | 'empty' | 'failed'

export function usePlaceSearch(
  bias: () => MapPoint | null,
  onPlace: (point: MapPoint) => void,
) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [status, setStatus] = useState<PlaceSearchStatus>('idle')
  const session = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const request = useRef<AbortController>(undefined)

  /** Drops a pending or in-flight request; its answer is no longer wanted. */
  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    request.current?.abort()
  }, [])
  useEffect(() => cancel, [cancel])

  const suggest = useCallback(
    async (input: string) => {
      const controller = new AbortController()
      request.current = controller
      session.current ??= randomUUID()
      setStatus('searching')
      try {
        const found = await suggestPlaces(
          input,
          session.current,
          bias(),
          controller.signal,
        )
        if (controller.signal.aborted) return
        setSuggestions(found)
        setStatus(found.length ? 'idle' : 'empty')
      } catch {
        if (controller.signal.aborted) return
        captureHandledError('[usePlaceSearch] search')
        setSuggestions([])
        setStatus('failed')
      }
    },
    [bias],
  )

  const changeQuery = useCallback(
    (text: string) => {
      setQuery(text)
      cancel()
      const input = text.trim()
      if (input.length < PLACE_SEARCH_MIN_CHARS) {
        setSuggestions([])
        setStatus('idle')
        return
      }
      timer.current = setTimeout(
        () => void suggest(input),
        PLACE_SEARCH_DEBOUNCE_MS,
      )
    },
    [cancel, suggest],
  )

  const choose = useCallback(
    async ({ placeId }: PlaceSuggestion) => {
      const token = session.current
      if (!token) return
      // Place Details ends the session, whatever it answers.
      session.current = null
      cancel()
      Keyboard.dismiss()
      setQuery('')
      setSuggestions([])
      setStatus('searching')
      const controller = new AbortController()
      request.current = controller
      try {
        const point = await locatePlace(placeId, token, controller.signal)
        if (controller.signal.aborted) return
        onPlace(point)
        setStatus('idle')
      } catch {
        if (controller.signal.aborted) return
        captureHandledError('[usePlaceSearch] locate')
        setStatus('failed')
      }
    },
    [cancel, onPlace],
  )

  return { query, suggestions, status, changeQuery, choose }
}
