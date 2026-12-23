/**
 * lib/location.ts
 * Background Live-fix acquisition (ADR 0002, amended). A single module-level
 * task, not tied to any screen's lifecycle: it starts when the camera opens
 * and keeps running while the user works through the rest of the submission.
 *
 * The task cannot be restarted while it's actively watching — only once it
 * has settled (a good-enough fix, or the stale window ran out) does it
 * become eligible to fire again, which happens automatically on a timer
 * rather than needing another caller to notice and re-trigger it.
 *
 * Gated on the data-collection disclosure, not just OS permission: the app
 * stays usable without consent (photos still capture, submission still
 * works), but location — privileged data per the disclosure — is never
 * touched until the user has accepted it.
 */
import { hasAcceptedConsent } from '@/src/shared/consent/useConsentStore'
import {
  LOCATION_ACCURACY_THRESHOLD_M,
  LOCATION_STALE_THRESHOLD_MS,
} from '@/src/core/location/location'
import { askForLocationAccess } from '@/src/features/permissions/lib/locationAccessPrompt'
import { locationPermission } from '@/src/features/permissions/lib/locationPermission'
import * as Device from 'expo-device'
import * as Location from 'expo-location'
import { create } from 'zustand'

export interface CapturedLocation {
  latitude: number
  longitude: number
  accuracy?: number | null
  timestamp: string
}

export type LocationCaptureStatus = 'idle' | 'pending' | 'resolved'

export interface LocationCaptureState {
  status: LocationCaptureStatus
  startedAt: number | null
  result: CapturedLocation | undefined
}

// Emulators rarely have a usable GPS fix without manually driving Extended
// Controls each run, so stub it in dev to keep the location path exercisable
// without that. Physical dev-build devices have real GPS and no Extended
// Controls equivalent, so they're excluded from the stub via Device.isDevice.
const DEV_STUB_LOCATION = { latitude: 34.6834, longitude: -82.8374 }

// ─── Singleton state ───────────────────────────────────────────────────────

/** The acquisition's state. Timers and the watch stay module variables. */
const useLocationCaptureStore = create<LocationCaptureState>(() => ({
  status: 'idle',
  startedAt: null,
  result: undefined,
}))
let watchSubscription: { remove: () => void } | null = null
let settleTimer: ReturnType<typeof setTimeout> | null = null
let recheckTimer: ReturnType<typeof setTimeout> | null = null
// Bumped by stopLocationCapture. A start still awaiting the OS when the
// draft is torn down sees a newer generation and stops, instead of starting
// a watch nobody will ever remove.
let captureGeneration = 0
// True across a start's awaits, before `status` turns 'pending': a second
// caller in that window (recheck timer, second screen) must not start a
// second watch.
let startInFlight = false

const setState = (patch: Partial<LocationCaptureState>) =>
  useLocationCaptureStore.setState(patch)

function stopWatching() {
  if (settleTimer) {
    clearTimeout(settleTimer)
    settleTimer = null
  }
  if (watchSubscription) {
    watchSubscription.remove()
    watchSubscription = null
  }
}

// Once settled (good fix or stale timeout), schedule the automatic retry —
// this is what makes "cannot be restarted while ongoing, but reacquires once
// stale" self-perpetuating without needing another caller to trigger it.
function scheduleRecheck() {
  if (recheckTimer) clearTimeout(recheckTimer)
  // The automatic retry never prompts: no one asked for it just now.
  recheckTimer = setTimeout(() => {
    void startLocationCapture()
  }, LOCATION_STALE_THRESHOLD_MS)
}

function resolve() {
  stopWatching()
  setState({ status: 'resolved' })
  scheduleRecheck()
}

/**
 * Starts (or, once stale, restarts) the background Live-fix acquisition.
 * No-op while a fetch is actively in flight — the ongoing process cannot be
 * restarted, only allowed to settle or reacquire on its own schedule.
 *
 * `prompt: true` asks for any Location access that is missing, even while a
 * watch runs (#611). Only the camera passes it, as capture becomes possible:
 * that is the moment the user needs a Live fix (Apple HIG: ask when the
 * feature is used). A denial falls back to the Map picker (ADR 0002).
 */
export async function startLocationCapture({
  prompt = false,
}: { prompt?: boolean } = {}): Promise<void> {
  if (!hasAcceptedConsent()) {
    if (__DEV__) console.log('[location] no consent — not starting')
    return
  }

  const generation = captureGeneration
  const isCurrent = () => generation === captureGeneration

  let asked: boolean | undefined
  if (prompt) {
    asked = await askForLocationAccess(() => {
      if (isCurrent()) void startLocationCapture()
    })
    if (!isCurrent()) return
  }

  if (getLocationCaptureState().status === 'pending') {
    if (__DEV__) console.log('[location] already pending — no-op')
    return
  }

  if (startInFlight) return
  startInFlight = true
  let usable = false
  try {
    usable = asked ?? (await locationPermission.check())
  } finally {
    startInFlight = false
  }
  if (!isCurrent()) return
  if (!usable) {
    if (__DEV__) console.log('[location] permission not usable — not starting')
    return
  }

  if (recheckTimer) {
    clearTimeout(recheckTimer)
    recheckTimer = null
  }
  setState({ status: 'pending', startedAt: Date.now(), result: undefined })

  if (__DEV__ && !Device.isDevice) {
    setState({
      result: { ...DEV_STUB_LOCATION, timestamp: new Date().toISOString() },
    })
    resolve()
    return
  }

  settleTimer = setTimeout(resolve, LOCATION_STALE_THRESHOLD_MS)

  const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true)
  if (__DEV__) console.log('[location] OS location services:', servicesOn)
  if (!isCurrent()) return

  if (__DEV__) console.log('[location] starting watchPositionAsync')

  try {
    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 1000,
        // Off, the app asks with its own dialog (and the automatic retry
        // never asks): keep the OS one from opening over it.
        mayShowUserSettingsDialog: servicesOn !== false,
      },
      (fix) => {
        if (!isCurrent()) return
        const candidate: CapturedLocation = {
          latitude: fix.coords.latitude,
          longitude: fix.coords.longitude,
          accuracy: fix.coords.accuracy,
          timestamp: new Date(fix.timestamp).toISOString(),
        }
        const best = getLocationCaptureState().result
        const isBetter =
          best == null ||
          (candidate.accuracy ?? Infinity) < (best.accuracy ?? Infinity)
        if (isBetter) setState({ result: candidate })

        if (
          candidate.accuracy != null &&
          candidate.accuracy < LOCATION_ACCURACY_THRESHOLD_M
        ) {
          resolve()
        }
      },
    )
    // Stopped, or already settled by an early fix or the settle timer,
    // while the subscription was being created: nothing will remove it.
    if (!isCurrent() || getLocationCaptureState().status !== 'pending') {
      subscription.remove()
      return
    }
    watchSubscription?.remove()
    watchSubscription = subscription
    if (__DEV__)
      console.log('[location] watchPositionAsync resolved, subscription live')
  } catch (err) {
    if (__DEV__) console.log('[location] watchPositionAsync threw:', err)
    if (isCurrent()) resolve()
  }
}

export function getLocationCaptureState(): LocationCaptureState {
  return useLocationCaptureStore.getState()
}

/** Live view of the background acquisition, for the Sighting Details icon. */
export function useLocationCapture(): LocationCaptureState {
  return useLocationCaptureStore()
}

/**
 * Tears the background acquisition down entirely — the recheck timer
 * otherwise reacquires every LOCATION_STALE_THRESHOLD_MS for the rest of the
 * app's lifetime. Call this when the submission the fix was for is done
 * (submitted or reset), not on navigation — the task is meant to survive
 * that.
 */
export function stopLocationCapture(): void {
  captureGeneration += 1
  stopWatching()
  if (recheckTimer) {
    clearTimeout(recheckTimer)
    recheckTimer = null
  }
  setState({ status: 'idle', startedAt: null, result: undefined })
}

/** Test-only: resets the module singleton between test cases. */
export function __resetLocationCaptureForTests(): void {
  stopLocationCapture()
}
