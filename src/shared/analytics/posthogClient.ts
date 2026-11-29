/**
 * shared/analytics/posthogClient.ts
 * The app's one PostHog SDK client, and the identity and screen rules
 * AnalyticsBridge (providers/AppProviders.tsx) applies to it.
 *
 * One client per process. PostHogProvider builds a new client whenever it
 * mounts and never shuts the old one down, so with consent gating the mount,
 * a revoked client kept sending lifecycle and uncaught-exception events, and
 * each re-consent installed another set of global handlers. Here the client
 * is created once and opted out on revocation instead.
 */

import {
  PostHogPersistedProperty,
  type PostHogFetchOptions,
  type PostHogFetchResponse,
} from '@posthog/core'
import { analyticsAllowed } from '@/src/shared/analytics/analytics'
import { currentAnalyticsId } from '@/src/shared/analytics/analyticsId'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import * as Device from 'expo-device'
import { PostHog, type PostHogOptions } from 'posthog-react-native'

let client: PostHog | null = null
let canSend = (_posthog: PostHog) => true

/**
 * The consent session: raised on every revocation, sign-out, account
 * switch and erasure (closePostHogClient). A request belongs to the session
 * of its first attempt. The SDK snapshots a batch body and retries it, so
 * without this a retry of A's batch could pass B's gate after a switch.
 */
let session = 0
// The SDK builds one headers object per request and reuses it on every
// retry, so it identifies the request across attempts. Pinned by the
// "retries across an account switch" test against the installed SDK.
const requestSessions = new WeakMap<object, number>()

function sessionOf(options: PostHogFetchOptions): number {
  const key = options.headers as object | undefined
  if (!key) return session
  const known = requestSessions.get(key)
  if (known !== undefined) return known
  requestSessions.set(key, session)
  return session
}

class ConsentPostHog extends PostHog {
  override fetch(
    url: string,
    options: PostHogFetchOptions,
  ): Promise<PostHogFetchResponse> {
    if (sessionOf(options) === session && !this.optedOut && canSend(this)) {
      return super.fetch(url, options)
    }
    // The SDK can flush an existing queue and reload flags while opted out.
    // A terminal response also stops the SDK from retrying this request.
    return Promise.resolve(new Response(null, { status: 403 }))
  }
}

function clearEventQueues(posthog: PostHog): void {
  posthog.setPersistedProperty(PostHogPersistedProperty.Queue, null)
  posthog.setPersistedProperty(PostHogPersistedProperty.AiQueue, null)
  posthog.setPersistedProperty(PostHogPersistedProperty.AiCaptureQueue, null)
  posthog.setPersistedProperty(PostHogPersistedProperty.LogsQueue, null)
}

useConsentStore.subscribe((state, previous) => {
  if (
    state.activeUid !== previous.activeUid ||
    (previous.analyticsAccepted === true && !analyticsAllowed())
  ) {
    closePostHogClient()
  }
})

/** Options for the app's client; exported for the SDK-backed tests. */
export const POSTHOG_OPTIONS: Omit<PostHogOptions, 'host'> = {
  // Sessions, opens and backgrounding give retention and crash-free-session
  // context for free; this app sells nothing, so no revenue events.
  captureAppLifecycleEvents: true,
  // Anonymous (signed-out) events create no person profile. The SDK default,
  // pinned so an upgrade cannot change cost or identity semantics silently.
  personProfiles: 'identified_only',
  // Capture unhandled JS exceptions globally. The root ErrorBoundary reports
  // render failures separately, so exclude console capture to avoid React's
  // console logging generating duplicate exceptions. uncaughtExceptions and
  // unhandledRejections are opt-in per key, not deep-merged with defaults:
  // omitting either silently disables it.
  errorTracking: {
    autocapture: {
      uncaughtExceptions: true,
      unhandledRejections: true,
      console: [],
    },
  },
}

/**
 * The client, created on first call and opted back in if a revocation opted
 * it out (opt-out is persisted across launches). Idempotent; call while the
 * analytics gate is open.
 */
export function openPostHogClient(
  apiKey: string,
  host: string,
  options: Omit<PostHogOptions, 'host'> = POSTHOG_OPTIONS,
  allowsRequest: (posthog: PostHog) => boolean = () => true,
): PostHog {
  canSend = allowsRequest
  if (!client) client = new ConsentPostHog(apiKey, { ...options, host })
  // Runs once the SDK has loaded persisted state, ahead of any capture
  // queued after it, so a replayed capture is not dropped as opted out.
  void client.optIn()
  return client
}

/** Stop all sending after consent or the analytics opt-in is revoked. */
export function closePostHogClient(): void {
  // Ends every in-flight request and pending retry, client or not.
  session += 1
  const posthog = client
  if (!posthog) return
  void posthog.optOut()
  // Clear immediately if ready and again after a pending storage restore.
  clearEventQueues(posthog)
  void posthog.ready().then(() => {
    if (posthog.optedOut) clearEventQueues(posthog)
  })
}

/**
 * Account deletion (#433): drop this device's identity and unsent events and
 * stop sending. The server erases the person; nothing here may recreate it.
 */
export function forgetPostHogDevice(): void {
  closePostHogClient()
  if (client) resetIdentity(client)
}

/**
 * Confirmed sign-out: stop sending and drop the last account's identity
 * from SDK storage, so nothing on the device still names the signed-out
 * account. Sending stays off; the next consented sign-in identifies anew.
 */
export function forgetSignedOutIdentity(): void {
  closePostHogClient()
  const posthog = client
  if (!posthog) return
  void posthog.ready().then(() => {
    if (posthog.optedOut) resetIdentity(posthog)
  })
}

/**
 * Resume collection after a deletion attempt, or after Delete My Data (#537)
 * reset the device identity. AnalyticsBridge identifies once per analytics id,
 * so a reset under a live session would leave the identity anonymous and the
 * send gate (distinct id equals the account's analytics id) shut. Identify
 * again here, under the account's current analytics id (the new one after a
 * Delete My Data); a no-op when the identity is intact.
 */
export function resumePostHogClient(uid: string): void {
  const posthog = client
  if (
    !posthog ||
    useConsentStore.getState().activeUid !== uid ||
    !analyticsAllowed()
  ) {
    return
  }
  void (async () => {
    await posthog.optIn()
    await posthog.ready()
    if (
      posthog.optedOut ||
      useConsentStore.getState().activeUid !== uid ||
      !analyticsAllowed()
    ) {
      return
    }
    registerDeviceProperties(posthog)
    syncPostHogIdentity(posthog, currentAnalyticsId(uid))
  })()
}

/** Test seam: opt the client out and forget it. */
export function resetPostHogClient(): void {
  void client?.optOut()
  client = null
}

/**
 * Hardware super properties, needed to compare camera performance. PostHog
 * already sends OS and app metadata. `reset()` clears super properties, so
 * this runs again after every reset.
 */
export function registerDeviceProperties(posthog: PostHog): void {
  posthog.register({
    device_model: Device.modelName,
    device_manufacturer: Device.manufacturer,
    is_physical_device: Device.isDevice,
  })
}

function resetIdentity(posthog: PostHog): void {
  posthog.reset([
    PostHogPersistedProperty.InstalledAppBuild,
    PostHogPersistedProperty.InstalledAppVersion,
    PostHogPersistedProperty.OptedOut,
  ])
}

function isIdentified(posthog: PostHog): boolean {
  return posthog.getDistinctId() !== posthog.getAnonymousId()
}

/**
 * Point the client's identity at the signed-in user's analytics id
 * (analyticsDistinctId: the Firebase UID, or the UID with an epoch after
 * Delete My Data), or back to anonymous when signed out. Reads identity from
 * the SDK's persisted state, not from memory: a launch that restores user A's
 * identity and then signs in user B must reset first, or `identify(B)` links
 * B to A's person. The same holds for a new analytics id of one account: the
 * SDK's `identify(new)` sends the current distinct id as `$anon_distinct_id`,
 * and PostHog merges that into the new person, so it would link the erased
 * person's id to the new one. Reset first, so the merged id is a fresh
 * anonymous one. An anonymous identity is merged on sign-in, so pre-sign-in
 * events count. UID only: no email or other directly identifying data.
 */
export function syncPostHogIdentity(
  posthog: PostHog,
  distinctId: string | null,
): void {
  if (distinctId !== null && posthog.getDistinctId() === distinctId) return
  if (isIdentified(posthog)) {
    clearEventQueues(posthog)
    resetIdentity(posthog)
    registerDeviceProperties(posthog)
  }
  if (distinctId !== null) posthog.identify(distinctId)
}

/**
 * Screen name from Expo Router segments: route groups and `index` dropped,
 * dynamic segments kept as their pattern (`/sighting/[id]`), so names group
 * by screen and never carry record ids.
 */
export function screenNameFromSegments(segments: readonly string[]): string {
  const visible = segments.filter(
    (segment) => !segment.startsWith('(') && segment !== 'index',
  )
  return `/${visible.join('/')}`
}
