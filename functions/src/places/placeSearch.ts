/**
 * The callable behind the Map picker's place search (#612): a proxy to Places
 * API (New), so the key stays on the server, as Google advises for mobile web
 * service calls. https://developers.google.com/maps/api-security-best-practices
 *
 * It relays two requests only, never arbitrary ones:
 * - `suggest`: Autocomplete (New).
 * - `locate`: Place Details (New) for the location alone, which closes the
 *   session and bills at Place Details Essentials.
 * https://developers.google.com/maps/documentation/places/web-service/session-pricing
 *
 * Nothing is stored or cached, and neither the typed text nor the key is
 * logged.
 */

import { HttpsError } from 'firebase-functions/v2/https'
import type { CallableRequest } from '../callable'

const PLACES_URL = 'https://places.googleapis.com/v1'
/** Google suggests waiting for three or four characters. */
const MIN_INPUT = 3
const MAX_INPUT = 200
/** The largest circle locationBias accepts, in meters. */
const BIAS_RADIUS_M = 50_000
const SESSION_TOKEN = /^[A-Za-z0-9_-]{16,64}$/
const PLACE_ID = /^[A-Za-z0-9_-]{1,512}$/
const FETCH_TIMEOUT_MS = 10_000
const RATE_LIMIT_MAX = 30
const RATE_LIMIT_WINDOW_MS = 60_000

const requestTimestampsByUid = new Map<string, number[]>()

/** Test seam: clears in-memory per-user rate limit windows. */
export function resetPlaceSearchRateLimits(): void {
  requestTimestampsByUid.clear()
}

function enforceRateLimit(uid: string, now: number): void {
  const cutoff = now - RATE_LIMIT_WINDOW_MS
  const recent = (requestTimestampsByUid.get(uid) ?? []).filter(
    (time) => time > cutoff,
  )
  if (recent.length >= RATE_LIMIT_MAX) {
    requestTimestampsByUid.set(uid, recent)
    throw new HttpsError(
      'resource-exhausted',
      'Too many place searches. Try again shortly.',
    )
  }
  recent.push(now)
  requestTimestampsByUid.set(uid, recent)
}

export interface PlaceSearchPorts {
  apiKey(): string
  fetch: typeof fetch
  now?: () => number
}

export interface PlaceSuggestion {
  placeId: string
  text: string
}

export type PlaceSearchResult =
  | { suggestions: PlaceSuggestion[] }
  | { location: { latitude: number; longitude: number } }

interface Point {
  latitude: number
  longitude: number
}

const invalid = (what: string) =>
  new HttpsError('invalid-argument', `Invalid ${what}.`)

function matching(value: unknown, pattern: RegExp, what: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) throw invalid(what)
  return value
}

const isPoint = (value: unknown): value is Point => {
  const point = value as Partial<Point> | null
  return (
    typeof point?.latitude === 'number' &&
    typeof point.longitude === 'number' &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180
  )
}

async function google(
  ports: PlaceSearchPorts,
  url: string,
  fieldMask: string,
  body?: unknown,
): Promise<unknown> {
  let response: Response
  try {
    response = await ports.fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': ports.apiKey(),
        'X-Goog-FieldMask': fieldMask,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
  } catch {
    console.error('[places] request failed')
    throw new HttpsError('unavailable', 'Place search is unavailable.')
  }
  if (!response.ok) {
    // Status only: an error body can echo the request.
    console.error('[places] Google responded', response.status)
    throw new HttpsError(
      response.status === 429 ? 'resource-exhausted' : 'unavailable',
      'Place search is unavailable.',
    )
  }
  return response.json()
}

export async function handlePlaceSearch(
  request: CallableRequest,
  ports: PlaceSearchPorts,
): Promise<PlaceSearchResult> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in first.')
  }
  enforceRateLimit(request.auth.uid, (ports.now ?? Date.now)())
  const data = (request.data ?? {}) as Record<string, unknown>
  const sessionToken = matching(
    data.sessionToken,
    SESSION_TOKEN,
    'sessionToken',
  )

  if (data.action === 'locate') {
    const placeId = matching(data.placeId, PLACE_ID, 'placeId')
    const body = (await google(
      ports,
      `${PLACES_URL}/places/${placeId}?sessionToken=${sessionToken}`,
      'location',
    )) as { location?: unknown }
    if (!isPoint(body.location)) {
      throw new HttpsError('not-found', 'That place has no location.')
    }
    const { latitude, longitude } = body.location
    return { location: { latitude, longitude } }
  }

  if (data.action !== 'suggest') throw invalid('action')
  const input = typeof data.input === 'string' ? data.input.trim() : ''
  if (input.length < MIN_INPUT || input.length > MAX_INPUT) {
    throw invalid('input')
  }
  const bias = data.bias
  if (bias !== undefined && !isPoint(bias)) throw invalid('bias')

  const body = (await google(
    ports,
    `${PLACES_URL}/places:autocomplete`,
    'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
    {
      input,
      sessionToken,
      ...(bias && {
        locationBias: {
          circle: {
            center: { latitude: bias.latitude, longitude: bias.longitude },
            radius: BIAS_RADIUS_M,
          },
        },
      }),
    },
  )) as {
    suggestions?: {
      placePrediction?: { placeId?: string; text?: { text?: string } }
    }[]
  }

  return {
    suggestions: (body.suggestions ?? []).flatMap(({ placePrediction }) => {
      const placeId = placePrediction?.placeId
      const text = placePrediction?.text?.text
      return placeId && text ? [{ placeId, text }] : []
    }),
  }
}
